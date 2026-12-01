import { buildManifest, parseSignatureHeader, signManifest, verifyWebhookSignature } from './webhook-signature';

const SECRET = 'secreto-de-prueba';
const TS = '1764612000000';

function signed(dataId: string, requestId: string, ts = TS) {
  return `ts=${ts},v1=${signManifest(buildManifest(dataId, requestId, ts), SECRET)}`;
}

describe('Firma de webhooks de Mercado Pago', () => {
  it('arma el manifiesto con el formato documentado y ; final', () => {
    expect(buildManifest('123456', 'req-abc', TS)).toBe(`id:123456;request-id:req-abc;ts:${TS};`);
  });

  it('pasa data.id alfanumérico a minúsculas', () => {
    expect(buildManifest('ABC123', 'r', TS)).toBe(`id:abc123;request-id:r;ts:${TS};`);
  });

  it('omite las partes que no vienen en la notificación', () => {
    expect(buildManifest(undefined, 'r', TS)).toBe(`request-id:r;ts:${TS};`);
    expect(buildManifest('1', undefined, TS)).toBe(`id:1;ts:${TS};`);
  });

  it('parsea el header sin importar el orden ni espacios', () => {
    expect(parseSignatureHeader('v1=abc, ts=123')).toEqual({ ts: '123', v1: 'abc' });
  });

  it('acepta una firma válida', () => {
    const result = verifyWebhookSignature(
      { xSignature: signed('2c9380', 'req-1'), xRequestId: 'req-1', dataId: '2c9380' },
      SECRET,
    );
    expect(result.valid).toBe(true);
  });

  it('rechaza si se firmó con otro secreto (por ej. el Access Token)', () => {
    const v1 = signManifest(buildManifest('1', 'r', TS), 'APP_USR-otro');
    const result = verifyWebhookSignature({ xSignature: `ts=${TS},v1=${v1}`, xRequestId: 'r', dataId: '1' }, SECRET);
    expect(result).toEqual({ valid: false, reason: 'firma no coincide' });
  });

  it('rechaza si alteraron el data.id', () => {
    const result = verifyWebhookSignature({ xSignature: signed('1', 'r'), xRequestId: 'r', dataId: '2' }, SECRET);
    expect(result.valid).toBe(false);
  });

  it('rechaza headers faltantes o mal formados sin lanzar excepción', () => {
    expect(verifyWebhookSignature({ xSignature: undefined, xRequestId: 'r', dataId: '1' }, SECRET).valid).toBe(false);
    expect(verifyWebhookSignature({ xSignature: 'basura', xRequestId: 'r', dataId: '1' }, SECRET).valid).toBe(false);
    expect(verifyWebhookSignature({ xSignature: 'ts=1,v1=corta', xRequestId: 'r', dataId: '1' }, SECRET).valid).toBe(false);
  });

  it('con tolerancia activada rechaza notificaciones viejas (replay)', () => {
    const input = { xSignature: signed('1', 'r'), xRequestId: 'r', dataId: '1' };
    const now = () => Number(TS) + 10 * 60 * 1000; // 10 minutos después
    expect(verifyWebhookSignature(input, SECRET, { toleranceSeconds: 300, now }).valid).toBe(false);
    expect(verifyWebhookSignature(input, SECRET, { toleranceSeconds: 900, now }).valid).toBe(true);
  });
});
