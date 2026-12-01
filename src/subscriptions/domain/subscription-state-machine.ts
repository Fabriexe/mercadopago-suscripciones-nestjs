import { MpPreapprovalStatus } from '../../mercadopago/mercadopago.types';

/** Estados internos de una suscripción. */
export enum SubscriptionStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

/**
 * Transiciones permitidas. Todo lo que no figure acá se rechaza.
 *
 *   PENDING ──► ACTIVE ◄──► PAUSED
 *      │          │            │
 *      ▼          ▼            ▼
 *  CANCELLED  CANCELLED/EXPIRED
 *
 * CANCELLED y EXPIRED son estados finales.
 */
const TRANSITIONS: Readonly<Record<SubscriptionStatus, readonly SubscriptionStatus[]>> = {
  [SubscriptionStatus.PENDING]: [SubscriptionStatus.ACTIVE, SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED],
  [SubscriptionStatus.ACTIVE]: [SubscriptionStatus.PAUSED, SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED],
  [SubscriptionStatus.PAUSED]: [SubscriptionStatus.ACTIVE, SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED],
  [SubscriptionStatus.CANCELLED]: [],
  [SubscriptionStatus.EXPIRED]: [],
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: SubscriptionStatus,
    readonly to: SubscriptionStatus,
  ) {
    super(`Transición inválida: ${from} → ${to}`);
  }
}

export function canTransition(from: SubscriptionStatus, to: SubscriptionStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Devuelve el nuevo estado o lanza InvalidTransitionError. Pasar al mismo estado es un no-op válido. */
export function transition(from: SubscriptionStatus, to: SubscriptionStatus): SubscriptionStatus {
  if (from === to) return from;
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
  return to;
}

export function isFinal(status: SubscriptionStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

/** Traduce el estado de Mercado Pago al estado interno. */
export function fromMercadoPagoStatus(status: MpPreapprovalStatus): SubscriptionStatus {
  switch (status) {
    case 'pending':
      return SubscriptionStatus.PENDING;
    case 'authorized':
      return SubscriptionStatus.ACTIVE;
    case 'paused':
      return SubscriptionStatus.PAUSED;
    case 'cancelled':
    case 'canceled':
      return SubscriptionStatus.CANCELLED;
    case 'expired':
      return SubscriptionStatus.EXPIRED;
    default: {
      const unknown: never = status;
      throw new Error(`Estado de Mercado Pago desconocido: ${String(unknown)}`);
    }
  }
}
