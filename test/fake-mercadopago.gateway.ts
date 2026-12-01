import {
  CreatePreapprovalRequest,
  MercadoPagoGateway,
  MpPreapproval,
  MpPreapprovalStatus,
} from '../src/mercadopago/mercadopago.types';

/** Doble de prueba de Mercado Pago: guarda preapprovals en memoria. */
export class FakeMercadoPagoGateway implements MercadoPagoGateway {
  readonly preapprovals = new Map<string, MpPreapproval>();
  readonly idempotencyKeys: string[] = [];
  private counter = 0;

  async createPreapproval(body: CreatePreapprovalRequest, idempotencyKey: string): Promise<MpPreapproval> {
    this.idempotencyKeys.push(idempotencyKey);
    const id = `2c9380${++this.counter}`;
    const preapproval: MpPreapproval = {
      id,
      status: 'pending',
      external_reference: body.external_reference,
      payer_email: body.payer_email,
      reason: body.reason,
      init_point: `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=${id}`,
    };
    this.preapprovals.set(id, preapproval);
    return { ...preapproval };
  }

  async getPreapproval(id: string): Promise<MpPreapproval> {
    const found = this.preapprovals.get(id);
    if (!found) throw new Error(`preapproval ${id} no existe`);
    return { ...found };
  }

  async updatePreapprovalStatus(id: string, status: 'paused' | 'authorized' | 'cancelled'): Promise<MpPreapproval> {
    return this.setRemoteStatus(id, status);
  }

  /** Simula un cambio hecho del lado de Mercado Pago (por ej. el pagador autorizó). */
  setRemoteStatus(id: string, status: MpPreapprovalStatus): MpPreapproval {
    const found = this.preapprovals.get(id);
    if (!found) throw new Error(`preapproval ${id} no existe`);
    found.status = status;
    return { ...found };
  }
}
