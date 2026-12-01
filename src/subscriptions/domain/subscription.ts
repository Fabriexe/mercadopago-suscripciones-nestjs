import { SubscriptionStatus } from './subscription-state-machine';

export interface StatusChange {
  from: SubscriptionStatus;
  to: SubscriptionStatus;
  at: string;
  source: 'api' | 'webhook';
}

export interface Subscription {
  /** ID interno (también se envía como external_reference a Mercado Pago). */
  id: string;
  mpPreapprovalId: string;
  payerEmail: string;
  reason: string;
  amount: number;
  currencyId: string;
  status: SubscriptionStatus;
  checkoutUrl?: string;
  history: StatusChange[];
  createdAt: string;
  updatedAt: string;
}
