import { Module } from '@nestjs/common';
import { MercadoPagoClient } from './mercadopago.client';
import { MERCADOPAGO_GATEWAY } from './mercadopago.types';

@Module({
  providers: [{ provide: MERCADOPAGO_GATEWAY, useClass: MercadoPagoClient }],
  exports: [MERCADOPAGO_GATEWAY],
})
export class MercadoPagoModule {}
