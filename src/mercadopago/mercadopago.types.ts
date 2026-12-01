/** Estados que devuelve la API de Preapproval de Mercado Pago. */
export type MpPreapprovalStatus = 'pending' | 'authorized' | 'paused' | 'cancelled' | 'canceled' | 'expired';

export interface CreatePreapprovalRequest {
  reason: string;
  external_reference: string;
  payer_email: string;
  back_url: string;
  status: 'pending';
  auto_recurring: {
    frequency: number;
    frequency_type: 'days' | 'months';
    transaction_amount: number;
    currency_id: string;
    start_date?: string;
    end_date?: string;
  };
}

export interface MpPreapproval {
  id: string;
  status: MpPreapprovalStatus;
  external_reference?: string;
  payer_email?: string;
  reason?: string;
  init_point?: string;
  next_payment_date?: string;
  date_created?: string;
  last_modified?: string;
}

/** Puerto (interfaz) del cliente: permite reemplazarlo por un fake en los tests. */
export interface MercadoPagoGateway {
  createPreapproval(body: CreatePreapprovalRequest, idempotencyKey: string): Promise<MpPreapproval>;
  getPreapproval(id: string): Promise<MpPreapproval>;
  updatePreapprovalStatus(id: string, status: 'paused' | 'authorized' | 'cancelled'): Promise<MpPreapproval>;
}

export const MERCADOPAGO_GATEWAY = Symbol('MERCADOPAGO_GATEWAY');
