# Geskko — tiendas online con pedidos por WhatsApp

Una sola plataforma donde cada comercio tiene su tienda online con su marca, recibe pedidos armados por WhatsApp y paga una cuota mensual que la mantiene activa. El cliente nunca recibe código: recibe un link a su tienda y un usuario para su panel.

| Pantalla | Dirección | Quién la usa |
| --- | --- | --- |
| Página de venta | `/` | Público |
| Tienda | `/<link-del-comercio>` | Clientes finales |
| Seguimiento del pedido (Premium) | `/<link>/pedido/<código>` | Clientes finales |
| Panel del comercio | `/panel` | Dueño del comercio |
| Panel de control | `/admin` | Vos (superadmin) |

## Probarlo ya (modo demo)

Sin configurar nada, la app corre en **modo demo**: toda la plataforma funciona dentro del navegador, con datos de ejemplo.

```bash
npm install
npm run dev
```

Abrí http://localhost:5173 y entrá en `/login` con los botones de acceso de prueba:

- Administrador: `admin@demo.com` / `admin1234`
- Comercio: `demo@demo.com` / `demo1234`

Hay cinco comercios de ejemplo en distintos estados (activo, cortesía, en gracia y suspendido) para ver el panel de control funcionando. "Reiniciar demo", en la barra amarilla, vuelve todo al estado inicial.

## Cómo está armado

```
src/
  lib/types.ts        Tipos del dominio (comercio, producto, pedido, pago…)
  lib/domain.ts       Reglas de negocio: precios, vencimientos, horarios, mensajes de WhatsApp
  lib/templates.ts    Plantillas por rubro (la "Genérica" es la base de todas)
  api/api.ts          Contrato único de datos
  api/local.ts        Modo demo (localStorage)
  api/supabase.ts     Producción (Supabase)
  pages/store/        Tienda pública y seguimiento
  pages/panel/        Panel del comercio
  pages/admin/        Panel de control (clientes, membresías, cobros, plantillas, planes)
supabase/
  migrations/         Tablas, seguridad por filas y funciones de servidor
  functions/          Edge Function para crear usuarios de comercios
  tests/              Pruebas de la base (aislamiento, precios, vencimientos, pagos)
scripts/
  test-db.sh          Corre las pruebas de la base en un Postgres local
  e2e.mjs             Prueba de punta a punta en el navegador (modo demo)
```

### Plantilla genérica y clientes nuevos

Todo comercio usa **el mismo código y el mismo diseño**. Lo que cambia por cliente son datos: logo, portada, colores, tipografía, estilo de tarjetas, textos, horarios, envíos, medios de pago y catálogo. Por eso:

- **La plantilla "Genérica"** (`src/lib/templates.ts`) es la base. Cada rubro (Gastronomía, Indumentaria, Comercio general) solo pisa textos, colores y productos de ejemplo. Sumar un rubro nuevo es agregar una entrada en ese archivo.
- **Para un cliente nuevo**, en `/admin`, entrás a "Nuevo cliente" y elegís una plantilla, **o copiás un cliente existente** (diseño, configuración y catálogo). Queda funcionando en el momento, con su link y su usuario.
- Una mejora en el código llega a todos los clientes a la vez, y el bloqueo por falta de pago no se puede saltear porque se controla del lado del servidor.

### Estilos y vista previa en vivo

- `src/lib/styles.ts` define 20 estilos de fábrica (5 por rubro). Cada uno combina colores, tipografía, diseño de productos (tarjetas, lista, foto grande, compacta o carta), tamaño de imagen, bordes, botones, fondo (claro, crema u oscuro), portada y animaciones.
- En **Apariencia** el comercio elige un estilo y lo ajusta; el administrador además puede **guardarlo como estilo** propio. En **Panel de control → Estilos** se renombran o borran.
- Apariencia, Configuración y Productos muestran la tienda real en un teléfono que se actualiza al instante (la tienda abierta con `?preview=1` recibe los cambios por `postMessage`).
- Las ayudas turquesa se apagan con el interruptor “Mostrar ayudas” del menú.

### Membresías

Cada comercio tiene una fecha **"pagado hasta"**:

- **Activo**: la fecha es futura.
- **Cortesía**: le regalaste días; funciona como activo.
- **En gracia**: venció hace 5 días o menos (configurable). La tienda sigue andando y el panel muestra un aviso para pagar.
- **Suspendido**: pasaron los días de gracia. La tienda muestra "temporalmente no disponible" y el dueño solo ve "Plan y pago". No se borra nada.
- **Baja**: lo diste de baja vos. Los datos se conservan.

Al registrar un pago, la fecha se extiende desde el vencimiento anterior, así que pagar antes no hace perder días. Si el comercio ya estaba suspendido, se cuenta desde hoy. Un mismo pago de Mercado Pago (por su id) nunca se acredita dos veces.

## Pasar a producción

### 1. Supabase (base de datos, login, fotos)

1. Creá un proyecto en https://supabase.com (plan gratuito).
2. En **SQL Editor**, pegá y corré `supabase/setup.sql` (todas las migraciones juntas). Guía paso a paso: [docs/PUESTA-EN-PRODUCCION.md](docs/PUESTA-EN-PRODUCCION.md).
3. En **Authentication → Users → Add user**, creá tu usuario de administrador (con "Auto confirm").
4. En **SQL Editor**, convertilo en superadmin:
   ```sql
   insert into public.profiles (user_id, email, role)
   select id, email, 'superadmin' from auth.users where email = 'TU_EMAIL';
   ```
5. Publicá la función que crea los usuarios de los comercios (requiere la [CLI de Supabase](https://supabase.com/docs/guides/cli)):
   ```bash
   supabase link --project-ref TU_PROJECT_REF
   supabase functions deploy admin-users
   ```
6. En **Authentication → Providers → Email**, desactivá "Allow new users to sign up". Las cuentas de los comercios las creás vos desde el panel.

### 2. Cloudflare Pages (la web)

1. En Cloudflare, **Workers & Pages → Create → Pages → Connect to Git** y elegí este repositorio.
2. Build command: `npm run build` · Output directory: `dist`.
3. Variables de entorno: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (en Supabase, en **Project Settings → API**).
4. Cada push a `main` publica solo. Después podés sumar tu dominio `.com.ar`.

### 3. GitHub (respaldos y mantener el plan gratuito activo)

En **Settings → Secrets and variables → Actions** del repositorio:

- `SUPABASE_URL` y `SUPABASE_ANON_KEY`: los usa `keepalive.yml`, que consulta la base cada 3 días para que no se pause.
- `SUPABASE_DB_URL`: la cadena de conexión (Project Settings → Database). La usa `backup.yml` para el respaldo semanal, que queda como artefacto privado por 90 días.

## Pruebas

```bash
npm run build:demo && npx vite preview --port 4173 &
npm run test:e2e   # tienda, pedido, panel, seguimiento, cobro, alta de cliente
node scripts/e2e-estilos.mjs   # estilos, vista previa en vivo, ajustes, página de venta
node scripts/e2e-cobros.mjs    # Mercado Pago simulado, pagos informados, link de pago
node scripts/e2e-panel.mjs     # inicio del comercio, feriados, guardado parcial, avisos sin guardar, sesión 24 h
node scripts/e2e-premium.mjs   # promociones, stock, tablero, cocina, Excel, abrir fuera de horario, prueba Premium
node --experimental-strip-types scripts/test-promos.ts  # promociones: el navegador calcula igual que el servidor
deno run --allow-env --allow-read --allow-net supabase/functions/tests/webhook_test.ts
node scripts/landing-shots.cjs # regenera las capturas del carrusel de la página principal (public/landing/m)

# Base de datos (necesita un Postgres 16 local)
PGHOST=localhost PGUSER=postgres npm run test:db
```

GitHub Actions corre el lint, el build y las pruebas de la base en cada push.

## Estado del plan

| Fase | Estado |
| --- | --- |
| 0. Definiciones | Pendiente: marca, dominio, precios finales, monotributo |
| 1. Base técnica | Lista: tablas, roles, seguridad por filas, respaldo y keepalive |
| 2. Plantilla de tienda | Lista: menú, variantes, carrito, WhatsApp, precio recalculado en el servidor, temas |
| 3. Panel del comercio | Listo: productos, fotos comprimidas, horarios, zonas, alias, QR |
| 4. Panel de administrador | Listo: clientes, alta desde plantilla, copia de clientes, importar planilla, pagos, cortesía, bloqueo automático |
| 5. Cobros | Listo: Mercado Pago (Checkout Pro + webhook verificado) y transferencias desde cualquier app con “Informar pago”. Guía: [docs/MERCADO-PAGO.md](docs/MERCADO-PAGO.md) |
| 6. Premium | Listo: tablero en tiempo real, sonido, avisos por WhatsApp editables, seguimiento, estadísticas |
| 7. Página de venta | Versión inicial; faltan capturas, preguntas frecuentes, términos y privacidad |
| 8. Pilotos | Pendiente |

Pendientes técnicos conocidos:

- Débito automático mensual (suscripción de Mercado Pago), si se quiere sumar al pago por link.
- Anti-robots invisible de Cloudflare Turnstile en el formulario de pedido. El límite por teléfono y por minuto ya está activo.
- Íconos del manifiesto por comercio, para que cada tienda se instale con su propio logo.
