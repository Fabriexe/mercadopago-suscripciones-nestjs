import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { MERCADOPAGO_GATEWAY, MercadoPagoGateway } from '../mercadopago/mercadopago.types';
import { Subscription } from './domain/subscription';
import {
  InvalidTransitionError,
  SubscriptionStatus,
  canTransition,
  fromMercadoPagoStatus,
  isFinal,
  transition,
} from './domain/subscription-state-machine';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { SUBSCRIPTIONS_REPOSITORY, SubscriptionsRepository } from './subscriptions.repository';

export type SyncResult =
  | { outcome: 'updated'; from: SubscriptionStatus; to: SubscriptionStatus }
  | { outcome: 'unchanged'; status: SubscriptionStatus }
  | { outcome: 'ignored'; reason: string };

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    @Inject(MERCADOPAGO_GATEWAY) private readonly mercadoPago: MercadoPagoGateway,
    @Inject(SUBSCRIPTIONS_REPOSITORY) private readonly repository: SubscriptionsRepository,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Crea la suscripción en estado PENDING y devuelve el link de checkout de Mercado Pago. */
  async create(dto: CreateSubscriptionDto): Promise<Subscription> {
    const id = randomUUID();
    const preapproval = await this.mercadoPago.createPreapproval(
      {
        reason: dto.reason,
        external_reference: id,
        payer_email: dto.payerEmail,
        back_url: `${this.config.publicBaseUrl}/subscriptions/${id}`,
        status: 'pending',
        auto_recurring: {
          frequency: dto.frequency,
          frequency_type: dto.frequencyType,
          transaction_amount: dto.amount,
          currency_id: this.config.currencyId,
        },
      },
      id, // misma clave de idempotencia que el ID interno: un reintento no duplica la suscripción
    );

    const now = new Date().toISOString();
    const subscription: Subscription = {
      id,
      mpPreapprovalId: preapproval.id,
      payerEmail: dto.payerEmail,
      reason: dto.reason,
      amount: dto.amount,
      currencyId: this.config.currencyId,
      status: fromMercadoPagoStatus(preapproval.status),
      checkoutUrl: preapproval.init_point,
      history: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.repository.save(subscription);
    return subscription;
  }

  async findById(id: string): Promise<Subscription> {
    const subscription = await this.repository.findById(id);
    if (!subscription) throw new NotFoundException(`Suscripción ${id} no encontrada`);
    return subscription;
  }

  pause(id: string): Promise<Subscription> {
    return this.changeStatusFromApi(id, SubscriptionStatus.PAUSED, 'paused');
  }

  resume(id: string): Promise<Subscription> {
    return this.changeStatusFromApi(id, SubscriptionStatus.ACTIVE, 'authorized');
  }

  cancel(id: string): Promise<Subscription> {
    return this.changeStatusFromApi(id, SubscriptionStatus.CANCELLED, 'cancelled');
  }

  /**
   * Sincroniza el estado local con el estado REAL en Mercado Pago.
   * Se llama desde el webhook: la notificación solo avisa que algo cambió,
   * nunca se confía en el body, siempre se consulta la API.
   * Es idempotente: procesar dos veces el mismo evento no cambia nada.
   */
  async syncFromMercadoPago(mpPreapprovalId: string): Promise<SyncResult> {
    const subscription = await this.repository.findByPreapprovalId(mpPreapprovalId);
    if (!subscription) {
      return { outcome: 'ignored', reason: `preapproval ${mpPreapprovalId} no pertenece a esta app` };
    }

    const remote = await this.mercadoPago.getPreapproval(mpPreapprovalId);
    const target = fromMercadoPagoStatus(remote.status);
    const current = subscription.status;

    if (current === target) return { outcome: 'unchanged', status: current };

    if (!canTransition(current, target)) {
      // Puede pasar si llegan eventos desordenados o si el estado local ya es final.
      this.logger.warn(`Transición ignorada para ${subscription.id}: ${current} → ${target}`);
      return { outcome: 'ignored', reason: `transición inválida ${current} → ${target}` };
    }

    this.applyTransition(subscription, target, 'webhook');
    await this.repository.save(subscription);
    return { outcome: 'updated', from: current, to: target };
  }

  private async changeStatusFromApi(
    id: string,
    target: SubscriptionStatus,
    mpStatus: 'paused' | 'authorized' | 'cancelled',
  ): Promise<Subscription> {
    const subscription = await this.findById(id);
    if (!canTransition(subscription.status, target)) {
      throw new ConflictException(
        isFinal(subscription.status)
          ? `La suscripción ya está ${subscription.status} y no admite cambios`
          : `No se puede pasar de ${subscription.status} a ${target}`,
      );
    }
    await this.mercadoPago.updatePreapprovalStatus(subscription.mpPreapprovalId, mpStatus);
    this.applyTransition(subscription, target, 'api');
    await this.repository.save(subscription);
    return subscription;
  }

  private applyTransition(subscription: Subscription, target: SubscriptionStatus, source: 'api' | 'webhook'): void {
    const from = subscription.status;
    try {
      subscription.status = transition(from, target);
    } catch (error) {
      if (error instanceof InvalidTransitionError) throw new ConflictException(error.message);
      throw error;
    }
    const now = new Date().toISOString();
    subscription.history.push({ from, to: target, at: now, source });
    subscription.updatedAt = now;
  }
}
