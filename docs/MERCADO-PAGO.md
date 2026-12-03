# Cobro de cuotas: Mercado Pago y transferencias desde cualquier app

Tus clientes (los comercios) pagan la cuota desde **Plan y pago**, de dos formas:

| Forma | Con qué pagan | Cómo se acredita |
| --- | --- | --- |
| **Mercado Pago** | Tarjeta de crédito o débito de cualquier banco, dinero en cuenta de Mercado Pago, efectivo en Rapipago o Pago Fácil. No necesitan cuenta de Mercado Pago. | Sola, al instante (en efectivo, cuando pagan en el local). |
| **Transferencia** | Cualquier app o banco: Mercado Pago, Ualá, Naranja X, MODO, Brubank, Cuenta DNI, Personal Pay, Lemon, Prex o homebanking. Transfieren a tu alias y tocan **Informar pago** (con comprobante opcional). | Vos la aprobás con un clic en **Cobros → Pagos para confirmar**. |

Pueden pagar 1, 3, 6 o 12 meses juntos. Los días se suman al vencimiento actual.

La transferencia funciona desde el primer momento. Para activar Mercado Pago seguí estos pasos (unos 20 minutos).

## 1. Base de datos

En Supabase → **SQL Editor**, pegá y corré, en este orden:

1. [`supabase/migrations/20261204000005_cobros.sql`](../supabase/migrations/20261204000005_cobros.sql)
2. [`supabase/migrations/20261204000006_comprobantes_storage.sql`](../supabase/migrations/20261204000006_comprobantes_storage.sql)

## 2. Credenciales de Mercado Pago

1. Entrá a https://www.mercadopago.com.ar/developers/panel con tu cuenta de Mercado Pago y tocá **Crear aplicación**.
2. Nombre: `Geskko`. Tipo de solución: **Pagos online** → **Checkout Pro**. Aceptá los términos.
3. En la aplicación, abrí **Credenciales de prueba** y copiá el **Access Token** (empieza con `TEST-`).
   Cuando termines de probar, usá las **Credenciales de producción** (empiezan con `APP_USR-`).

Nunca pegues el Access Token en un chat ni en el repositorio: va solo en Supabase.

## 3. Secretos en Supabase

En Supabase → **Edge Functions** → **Secrets** (o *Manage secrets*), agregá:

| Nombre | Valor |
| --- | --- |
| `MP_ACCESS_TOKEN` | el Access Token del paso 2 |
| `SITE_URL` | `https://apkdelivery.geskko.workers.dev` (o tu dominio) |

## 4. Publicar las funciones

En **Edge Functions** → **Deploy a new function** → **Via Editor**, creá:

1. **`mp-checkout`**: pegá [`supabase/functions/mp-checkout/index.ts`](../supabase/functions/mp-checkout/index.ts). Dejá **Verify JWT** activado.
2. **`mp-webhook`**: pegá [`supabase/functions/mp-webhook/index.ts`](../supabase/functions/mp-webhook/index.ts). **Desactivá “Verify JWT”** (en la configuración de la función): Mercado Pago no manda sesión y, si queda activado, los pagos no se acreditan solos.

Con la CLI: `supabase functions deploy mp-checkout` y `supabase functions deploy mp-webhook --no-verify-jwt`.

## 5. Avisos de pago (opcional, recomendado)

Cada pago ya le indica a Mercado Pago dónde avisar. Para sumar la firma de seguridad:

1. En tu aplicación de Mercado Pago → **Webhooks** → **Configurar notificaciones**.
2. URL: `https://zgyavyioffopasdiqqaf.supabase.co/functions/v1/mp-webhook`. Evento: **Pagos**.
3. Copiá la **clave secreta** que muestra y agregala en Supabase como secreto `MP_WEBHOOK_SECRET`.

## 6. Activar y probar

1. En tu panel → **Planes y ajustes**, activá **Cobrar cuotas con Mercado Pago** y tocá **Guardar cambios**.
2. Entrá al panel de un comercio de prueba → **Plan y pago** → **Pagar con Mercado Pago**.
3. Con credenciales de prueba, pagá con una tarjeta de prueba de Mercado Pago (están en la documentación de Mercado Pago, sección *Tarjetas de prueba*) usando un **usuario comprador de prueba**.
4. Al volver, el panel muestra “¡Pago acreditado!” y el vencimiento se extiende solo.

## Cómo protege los pagos

- El monto lo calcula el servidor con el precio del plan: no se puede pagar menos desde el navegador.
- Al llegar un aviso, el servidor consulta el pago a Mercado Pago y solo acredita si está **aprobado**, en **pesos** y por el **monto** esperado.
- Cada pago se acredita **una sola vez**, aunque Mercado Pago avise varias veces.
- Los comprobantes de transferencias se guardan en un espacio **privado**: solo los ven el comercio y vos.

## Pagos de los pedidos de cada tienda

Esto es aparte de la cuota. En **Configuración → Cobro y datos del pedido**, cada comercio puede:

- Activar **Transferencia** con su alias. El cliente la hace desde cualquier app o banco.
- Activar **Mercado Pago / link** y cargar su propio **link de pago** (de Mercado Pago, MODO, Ualá u otra app). Al confirmar el pedido, el cliente ve el botón **Pagar ahora** y el link también va en el mensaje de WhatsApp.
