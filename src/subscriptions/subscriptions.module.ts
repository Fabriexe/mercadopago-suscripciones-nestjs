import { Module } from '@nestjs/common';
import { MercadoPagoModule } from '../mercadopago/mercadopago.module';
import { SubscriptionsController } from './subscriptions.controller';
import { InMemorySubscriptionsRepository, SUBSCRIPTIONS_REPOSITORY } from './subscriptions.repository';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [MercadoPagoModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, { provide: SUBSCRIPTIONS_REPOSITORY, useClass: InMemorySubscriptionsRepository }],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
