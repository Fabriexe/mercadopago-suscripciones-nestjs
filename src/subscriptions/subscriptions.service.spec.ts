import { ConflictException } from '@nestjs/common';
import { FakeMercadoPagoGateway } from '../../test/fake-mercadopago.gateway';
import { AppConfig } from '../config/app.config';
import { SubscriptionStatus as S } from './domain/subscription-state-machine';
import { InMemorySubscriptionsRepository } from './subscriptions.repository';
import { SubscriptionsService } from './subscriptions.service';

const config: AppConfig = {
  port: 3000,
  publicBaseUrl: 'https://demo.example.com',
  currencyId: 'ARS',
  mercadoPago: { accessToken: 'x', webhookSecret: 'y', apiBaseUrl: 'http://unused', signatureToleranceSeconds: 0 },
};

describe('SubscriptionsService', () => {
  let mp: FakeMercadoPagoGateway;
  let service: SubscriptionsService;

  beforeEach(() => {
    mp = new FakeMercadoPagoGateway();
    service = new SubscriptionsService(mp, new InMemorySubscriptionsRepository(), config);
  });

  const create = () =>
    service.create({ payerEmail: 'test_user@testuser.com', reason: 'Plan Pro', amount: 5000, frequency: 1, frequencyType: 'months' });

  it('crea la suscripción en PENDING con link de checkout e idempotency key = id interno', async () => {
    const sub = await create();
    expect(sub.status).toBe(S.PENDING);
    expect(sub.checkoutUrl).toContain('preapproval_id=');
    expect(mp.idempotencyKeys).toEqual([sub.id]);
  });

  it('el webhook sincroniza PENDING → ACTIVE consultando la API, no el body', async () => {
    const sub = await create();
    mp.setRemoteStatus(sub.mpPreapprovalId, 'authorized');

    const result = await service.syncFromMercadoPago(sub.mpPreapprovalId);

    expect(result).toEqual({ outcome: 'updated', from: S.PENDING, to: S.ACTIVE });
    const saved = await service.findById(sub.id);
    expect(saved.status).toBe(S.ACTIVE);
    expect(saved.history).toHaveLength(1);
    expect(saved.history[0].source).toBe('webhook');
  });

  it('es idempotente: el mismo evento dos veces no duplica el historial', async () => {
    const sub = await create();
    mp.setRemoteStatus(sub.mpPreapprovalId, 'authorized');
    await service.syncFromMercadoPago(sub.mpPreapprovalId);
    const second = await service.syncFromMercadoPago(sub.mpPreapprovalId);

    expect(second).toEqual({ outcome: 'unchanged', status: S.ACTIVE });
    expect((await service.findById(sub.id)).history).toHaveLength(1);
  });

  it('ignora transiciones inválidas (eventos fuera de orden)', async () => {
    const sub = await create();
    mp.setRemoteStatus(sub.mpPreapprovalId, 'paused'); // PENDING → PAUSED no está permitido
    const result = await service.syncFromMercadoPago(sub.mpPreapprovalId);
    expect(result.outcome).toBe('ignored');
    expect((await service.findById(sub.id)).status).toBe(S.PENDING);
  });

  it('ignora preapprovals que no son de esta app', async () => {
    expect((await service.syncFromMercadoPago('desconocido')).outcome).toBe('ignored');
  });

  it('pausa, reanuda y cancela; después de cancelar no admite cambios', async () => {
    const sub = await create();
    mp.setRemoteStatus(sub.mpPreapprovalId, 'authorized');
    await service.syncFromMercadoPago(sub.mpPreapprovalId);

    expect((await service.pause(sub.id)).status).toBe(S.PAUSED);
    expect((await service.resume(sub.id)).status).toBe(S.ACTIVE);
    expect((await service.cancel(sub.id)).status).toBe(S.CANCELLED);
    await expect(service.resume(sub.id)).rejects.toBeInstanceOf(ConflictException);
  });

  it('no permite pausar una suscripción que todavía no fue autorizada', async () => {
    const sub = await create();
    await expect(service.pause(sub.id)).rejects.toBeInstanceOf(ConflictException);
  });
});
