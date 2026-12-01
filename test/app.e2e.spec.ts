import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MERCADOPAGO_GATEWAY } from '../src/mercadopago/mercadopago.types';
import { buildManifest, signManifest } from '../src/webhooks/webhook-signature';
import { FakeMercadoPagoGateway } from './fake-mercadopago.gateway';

const WEBHOOK_SECRET = 'secreto-e2e';

describe('API (e2e)', () => {
  let app: INestApplication;
  let mp: FakeMercadoPagoGateway;

  beforeAll(async () => {
    process.env.MP_ACCESS_TOKEN = 'TEST-token-falso';
    process.env.MP_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.PUBLIC_BASE_URL = 'https://demo.example.com';
    process.env.MP_SIGNATURE_TOLERANCE_SECONDS = '0';

    mp = new FakeMercadoPagoGateway();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MERCADOPAGO_GATEWAY)
      .useValue(mp)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(() => app.close());

  function webhook(dataId: string, opts: { secret?: string } = {}) {
    const ts = String(Date.now());
    const requestId = 'req-e2e-1';
    const v1 = signManifest(buildManifest(dataId, requestId, ts), opts.secret ?? WEBHOOK_SECRET);
    return request(app.getHttpServer())
      .post(`/webhooks/mercadopago?data.id=${dataId}&type=subscription_preapproval`)
      .set('x-signature', `ts=${ts},v1=${v1}`)
      .set('x-request-id', requestId)
      .send({ type: 'subscription_preapproval', action: 'updated', data: { id: dataId } });
  }

  it('flujo completo: crear → pagador autoriza → webhook → ACTIVE', async () => {
    const created = await request(app.getHttpServer())
      .post('/subscriptions')
      .send({ payerEmail: 'test_user@testuser.com', reason: 'Plan Pro', amount: 5000 })
      .expect(201);
    expect(created.body.status).toBe('PENDING');
    expect(created.body.checkoutUrl).toBeDefined();

    mp.setRemoteStatus(created.body.mpPreapprovalId, 'authorized');
    const hook = await webhook(created.body.mpPreapprovalId).expect(200);
    expect(hook.body.result).toEqual({ outcome: 'updated', from: 'PENDING', to: 'ACTIVE' });

    const fetched = await request(app.getHttpServer()).get(`/subscriptions/${created.body.id}`).expect(200);
    expect(fetched.body.status).toBe('ACTIVE');
  });

  it('rechaza con 401 un webhook firmado con otro secreto', async () => {
    await webhook('2c93801', { secret: 'no-es-el-secreto' }).expect(401);
  });

  it('valida el body de creación', async () => {
    await request(app.getHttpServer())
      .post('/subscriptions')
      .send({ payerEmail: 'no-es-email', reason: '', amount: -1 })
      .expect(400);
  });
});
