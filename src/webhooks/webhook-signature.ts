import { createHmac, timingSafeEqual } from 'node:crypto';

export interface SignatureInput {
  /** Header `x-signature`, formato: `ts=<TIMESTAMP>,v1=<HMAC>` */
  xSignature: string | undefined;
  /** Header `x-request-id` (se usa tal cual, sin trim ni normalización). */
  xRequestId: string | undefined;
  /** `data.id` tomado del QUERY STRING de la notificación (no del body). */
  dataId: string | undefined;
}

export type SignatureResult = { valid: true; ts: number } | { valid: false; reason: string };

/** Parsea `ts=...,v1=...` (el orden de las partes puede variar). */
export function parseSignatureHeader(header: string): { ts?: string; v1?: string } {
  const parts: Record<string, string> = {};
  for (const chunk of header.split(',')) {
    const index = chunk.indexOf('=');
    if (index === -1) continue;
    parts[chunk.slice(0, index).trim()] = chunk.slice(index + 1).trim();
  }
  return { ts: parts.ts, v1: parts.v1 };
}

/**
 * Arma el manifiesto que firma Mercado Pago:
 *   id:[data.id];request-id:[x-request-id];ts:[ts];
 * - Si data.id es alfanumérico se pasa a minúsculas.
 * - Si algún valor no viene en la notificación, se omite su parte del manifiesto.
 * - El `;` final es obligatorio.
 */
export function buildManifest(dataId: string | undefined, xRequestId: string | undefined, ts: string): string {
  let manifest = '';
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;
  return manifest;
}

export function signManifest(manifest: string, secret: string): string {
  return createHmac('sha256', secret).update(manifest).digest('hex');
}

/**
 * Valida que la notificación venga realmente de Mercado Pago.
 * Usa el SECRET DE WEBHOOKS (no el Access Token ni el Client Secret)
 * y compara en tiempo constante para no filtrar información por timing.
 */
export function verifyWebhookSignature(
  input: SignatureInput,
  secret: string,
  options: { toleranceSeconds?: number; now?: () => number } = {},
): SignatureResult {
  if (!input.xSignature) return { valid: false, reason: 'falta el header x-signature' };

  const { ts, v1 } = parseSignatureHeader(input.xSignature);
  if (!ts || !v1) return { valid: false, reason: 'x-signature mal formado' };
  if (!/^\d+$/.test(ts)) return { valid: false, reason: 'ts inválido' };
  if (!/^[a-f0-9]{64}$/i.test(v1)) return { valid: false, reason: 'v1 inválido' };

  const expected = signManifest(buildManifest(input.dataId, input.xRequestId, ts), secret);
  const matches = timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(v1.toLowerCase(), 'hex'));
  if (!matches) return { valid: false, reason: 'firma no coincide' };

  // Protección anti-replay opcional. Mercado Pago envía ts en milisegundos.
  const tolerance = options.toleranceSeconds ?? 0;
  const tsNumber = Number(ts);
  if (tolerance > 0) {
    const now = (options.now ?? Date.now)();
    const tsMs = ts.length <= 10 ? tsNumber * 1000 : tsNumber;
    if (Math.abs(now - tsMs) > tolerance * 1000) {
      return { valid: false, reason: 'notificación fuera de la ventana de tiempo permitida' };
    }
  }
  return { valid: true, ts: tsNumber };
}
