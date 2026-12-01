/**
 * Configuración tipada leída de variables de entorno.
 * Nunca se loguean ni se exponen los secretos.
 */
export interface AppConfig {
  port: number;
  mercadoPago: {
    accessToken: string;
    webhookSecret: string;
    apiBaseUrl: string;
    /** Tolerancia (segundos) del timestamp de la firma, para frenar replays. 0 = desactivado. */
    signatureToleranceSeconds: number;
  };
  publicBaseUrl: string;
  currencyId: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Falta la variable de entorno obligatoria ${name} (ver .env.example)`);
  }
  return value;
}

export function loadConfig(): AppConfig {
  return {
    port: Number(process.env.PORT ?? 3000),
    mercadoPago: {
      accessToken: required('MP_ACCESS_TOKEN'),
      webhookSecret: required('MP_WEBHOOK_SECRET'),
      apiBaseUrl: process.env.MP_API_BASE_URL ?? 'https://api.mercadopago.com',
      signatureToleranceSeconds: Number(process.env.MP_SIGNATURE_TOLERANCE_SECONDS ?? 300),
    },
    publicBaseUrl: required('PUBLIC_BASE_URL'),
    currencyId: process.env.CURRENCY_ID ?? 'ARS',
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
