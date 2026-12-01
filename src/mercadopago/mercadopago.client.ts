import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import {
  CreatePreapprovalRequest,
  MercadoPagoGateway,
  MpPreapproval,
} from './mercadopago.types';

export class MercadoPagoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

/**
 * Cliente HTTP mínimo para la API de Suscripciones (/preapproval).
 * Usa fetch nativo de Node para que cada request quede explícito y fácil de leer.
 */
@Injectable()
export class MercadoPagoClient implements MercadoPagoGateway {
  private readonly logger = new Logger(MercadoPagoClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  createPreapproval(body: CreatePreapprovalRequest, idempotencyKey: string): Promise<MpPreapproval> {
    return this.request<MpPreapproval>('POST', '/preapproval', body, {
      'X-Idempotency-Key': idempotencyKey,
    });
  }

  getPreapproval(id: string): Promise<MpPreapproval> {
    return this.request<MpPreapproval>('GET', `/preapproval/${encodeURIComponent(id)}`);
  }

  updatePreapprovalStatus(id: string, status: 'paused' | 'authorized' | 'cancelled'): Promise<MpPreapproval> {
    return this.request<MpPreapproval>('PUT', `/preapproval/${encodeURIComponent(id)}`, { status });
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<T> {
    const response = await fetch(`${this.config.mercadoPago.apiBaseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.config.mercadoPago.accessToken}`,
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });

    const text = await response.text();
    const parsed: unknown = text ? JSON.parse(text) : undefined;

    if (!response.ok) {
      // Se loguea el status y el path, nunca el token.
      this.logger.warn(`Mercado Pago respondió ${response.status} en ${method} ${path}`);
      throw new MercadoPagoApiError(`Error de Mercado Pago (${response.status})`, response.status, parsed);
    }
    return parsed as T;
  }
}
