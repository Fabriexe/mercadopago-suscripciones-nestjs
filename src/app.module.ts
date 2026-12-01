import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/config.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { WebhooksModule } from './webhooks/webhooks.module';

@Module({
  imports: [AppConfigModule, SubscriptionsModule, WebhooksModule],
})
export class AppModule {}
