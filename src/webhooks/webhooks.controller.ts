import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Logger,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { verifyWebhookSignature } from './webhook-signature';

interface MercadoPagoNotification {
  type?: string;
  action?: string;
  data?: { id?: string };
}

@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly subscriptions: SubscriptionsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Endpoint que se configura en "Tus integraciones → Webhooks" con el evento
   * "Planes y suscripciones". Mercado Pago espera un 200/201 rápido; si respondemos
   * con error (por ejemplo si su API no responde), reintenta más tarde.
   */
  @Post('mercadopago')
  @HttpCode(200)
  async handle(
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Query('data.id') queryDataId: string | undefined,
    @Query('type') queryType: string | undefined,
    @Body() body: MercadoPagoNotification,
  ) {
    const signature = verifyWebhookSignature(
      { xSignature, xRequestId, dataId: queryDataId },
      this.config.mercadoPago.webhookSecret,
      { toleranceSeconds: this.config.mercadoPago.signatureToleranceSeconds },
    );
    if (!signature.valid) {
      this.logger.warn(`Webhook rechazado: ${signature.reason}`);
      throw new UnauthorizedException('Firma inválida');
    }

    const type = body?.type ?? queryType;
    const resourceId = queryDataId ?? body?.data?.id;

    if (type !== 'subscription_preapproval' || !resourceId) {
      // Otros tópicos (por ej. subscription_authorized_payment) se confirman pero no se procesan en esta demo.
      return { received: true, processed: false };
    }

    const result = await this.subscriptions.syncFromMercadoPago(resourceId);
    this.logger.log(`Webhook ${type} ${resourceId}: ${JSON.stringify(result)}`);
    return { received: true, processed: true, result };
  }
}
