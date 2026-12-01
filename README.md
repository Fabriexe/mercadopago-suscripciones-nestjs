# Suscripciones con Mercado Pago en NestJS

API de ejemplo para **cobrar suscripciones mensuales con Mercado Pago** (API de Preapproval), con el manejo que una integración real necesita y que los tutoriales suelen saltear:

- ✅ **Checkout de suscripción**: crea la suscripción y devuelve el link de pago de Mercado Pago.
- 🔐 **Webhooks con verificación de firma HMAC-SHA256** (`x-signature`), comparación en tiempo constante y protección anti-replay.
- 🔁 **Máquina de estados** explícita (`PENDING → ACTIVE ⇄ PAUSED → CANCELLED/EXPIRED`) que rechaza transiciones inválidas.
- ♻️ **Idempotencia**: procesar el mismo webhook dos veces no cambia nada, y la creación usa `X-Idempotency-Key`.
- 🧠 **No se confía en el body del webhook**: siempre se consulta el estado real en la API de Mercado Pago.
- 🧪 **33 tests** (unitarios + end-to-end) con un doble de Mercado Pago, sin llamar a la API real.

> Proyecto de portfolio de [Fabricio Espejo](https://www.linkedin.com/in/fabricio-espejo/), desarrollador full-stack especializado en integraciones de pagos y e-commerce (Mercado Pago, MercadoLibre, TiendaNube, Shopify).

---

## Cómo funciona

```
Cliente            Esta API                         Mercado Pago
  │  POST /subscriptions  │                               │
  │──────────────────────►│  POST /preapproval (pending)  │
  │                       │──────────────────────────────►│
  │   { checkoutUrl }     │◄──────────────────────────────│
  │◄──────────────────────│                               │
  │                                                       │
  │  El pagador entra a checkoutUrl y autoriza el cobro   │
  │──────────────────────────────────────────────────────►│
  │                       │  POST /webhooks/mercadopago   │
  │                       │◄──────────────────────────────│  (firmado con x-signature)
  │                       │ 1. valida la firma HMAC       │
  │                       │ 2. GET /preapproval/{id}      │
  │                       │──────────────────────────────►│
  │                       │ 3. aplica la máquina de estados (PENDING → ACTIVE)
```

### Máquina de estados

| Desde \ Hacia | ACTIVE | PAUSED | CANCELLED | EXPIRED |
|---|:-:|:-:|:-:|:-:|
| **PENDING** | ✅ | ❌ | ✅ | ✅ |
| **ACTIVE** | — | ✅ | ✅ | ✅ |
| **PAUSED** | ✅ | — | ✅ | ✅ |
| **CANCELLED / EXPIRED** | ❌ | ❌ | ❌ | ❌ (finales) |

Si llega un evento que implica una transición inválida (por ejemplo, eventos desordenados), se registra y se ignora en lugar de corromper el estado.

### Verificación de la firma

Mercado Pago firma cada notificación. El servidor arma el manifiesto

```
id:[data.id];request-id:[x-request-id];ts:[ts];
```

donde `data.id` sale del **query string**, `x-request-id` del header y `ts` del header `x-signature` (`ts=...,v1=...`). Calcula el HMAC-SHA256 con la **clave secreta de Webhooks** y lo compara con `v1` usando `crypto.timingSafeEqual`. Ver [`src/webhooks/webhook-signature.ts`](src/webhooks/webhook-signature.ts).

---

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/subscriptions` | Crea la suscripción. Body: `{ payerEmail, reason, amount, frequency?, frequencyType? }`. Devuelve `checkoutUrl`. |
| `GET` | `/subscriptions/:id` | Estado actual e historial de cambios. |
| `POST` | `/subscriptions/:id/pause` | Pausa los cobros. |
| `POST` | `/subscriptions/:id/resume` | Reanuda los cobros. |
| `POST` | `/subscriptions/:id/cancel` | Cancela (estado final). |
| `POST` | `/webhooks/mercadopago` | Recibe las notificaciones de Mercado Pago. |

---

## Cómo correrlo

**Requisitos:** Node.js 20 o superior y una cuenta de Mercado Pago Developers.

```bash
npm install
cp .env.example .env      # completá las variables
npm test                  # 33 tests, no necesitan credenciales
npm run build && npm start
```

### Probar contra Mercado Pago (modo prueba)

1. En **Mercado Pago Developers → Tus integraciones**, creá una aplicación y dos **cuentas de prueba**: vendedor y comprador.
2. Copiá el **Access Token de prueba** del vendedor en `MP_ACCESS_TOKEN`.
3. Exponé tu API con un túnel HTTPS (por ejemplo `ngrok http 3000`) y poné esa URL en `PUBLIC_BASE_URL`.
4. En **Webhooks**, configurá `https://<tu-túnel>/webhooks/mercadopago` con el evento **Planes y suscripciones**, y copiá la **clave secreta** en `MP_WEBHOOK_SECRET`.
5. Creá una suscripción:

   ```bash
   curl -X POST http://localhost:3000/subscriptions \
     -H "Content-Type: application/json" \
     -d '{"payerEmail":"<email-del-comprador-de-prueba>","reason":"Plan Pro","amount":5000}'
   ```

6. Abrí `checkoutUrl` logueado con el **comprador de prueba** y autorizá con una tarjeta de prueba.
7. Llega el webhook y la suscripción pasa a `ACTIVE`: verificalo con `GET /subscriptions/:id`.

---

## Estructura

```
src/
├── config/           Configuración tipada desde variables de entorno
├── mercadopago/      Cliente HTTP de la API /preapproval (detrás de una interfaz)
├── subscriptions/
│   ├── domain/       Máquina de estados y modelo (sin dependencias de framework)
│   └── ...           Controller, servicio, DTOs y repositorio
└── webhooks/         Verificación de firma y endpoint de notificaciones
test/                 Doble de Mercado Pago y tests end-to-end
```

## Para llevarlo a producción

Esta demo usa un repositorio **en memoria** para poder correrla sin instalar nada. En un proyecto real se reemplaza `InMemorySubscriptionsRepository` por uno con base de datos (SQL Server, PostgreSQL) implementando la misma interfaz, se procesa el webhook en una cola (responder 200 primero y procesar después), y se agrega autenticación a los endpoints de gestión.

## Licencia

MIT
