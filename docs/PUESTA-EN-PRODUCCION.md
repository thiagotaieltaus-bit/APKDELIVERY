# Puesta en producción

Orden: primero Supabase (la base), después Cloudflare (la web). Son unos 20 minutos.

## A. Supabase

### 1. Crear el proyecto
1. En https://supabase.com/dashboard, **New project**.
2. Nombre: `apkdelivery`. Región: **South America (São Paulo)**, la más cercana a Argentina.
3. Generá la contraseña de la base y **guardala** (sirve para los respaldos).
4. Esperá un par de minutos a que termine de crearse.

### 2. Cargar la base de datos
1. Menú izquierdo: **SQL Editor** → **New query**.
2. Abrí [`supabase/setup.sql`](../supabase/setup.sql), tocá **Raw**, copiá todo y pegalo.
3. **Run**. Tiene que decir *Success. No rows returned*.

> **Si la base ya estaba cargada**, no vuelvas a correr `setup.sql`: corré solo las migraciones nuevas de [`supabase/migrations`](../supabase/migrations), en orden y una sola vez cada una. Por ejemplo, `20261205000007_feriados.sql` suma los días cerrados (feriados) y el cierre con motivo a la validación del servidor, y `20261206000008_promos_stock.sql` suma promociones, stock por unidades, la prueba de Premium de 7 días, abrir fuera de horario, borrar y reordenar pedidos y los descuentos por pagar 3, 6 o 12 meses. Después de esa migración, volvé a publicar la función `mp-checkout` (`supabase functions deploy mp-checkout`) para que Mercado Pago cobre con el descuento. Después vienen `20261207000009_retencion.sql` (borra cada día los pedidos de más de 30 días; si avisa que falta **pg_cron**, activalo en **Database → Extensions** y volvé a correrla) `20261208000010_turnos.sql` (turnos online: duración de cada servicio, agenda y control de horarios ocupados) y `20261209000011_pedidos_sin_telefono.sql` (los pedidos ya no piden teléfono porque el cliente escribe desde su WhatsApp, el seguimiento muestra la dirección y el alias, y "En preparación" pasa a "Aceptado").

### 3. Crear tu usuario de administrador
1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Tu email y una contraseña. Dejá tildado **Auto Confirm User**.
3. Volvé al **SQL Editor**, nueva consulta, reemplazá el email y corré:
   ```sql
   insert into public.profiles (user_id, email, role)
   select id, email, 'superadmin' from auth.users where email = 'TU_EMAIL';
   ```
   Tiene que decir *1 row affected*.

### 4. Cerrar el registro público
**Authentication** → **Sign In / Providers** (o **Providers → Email**): desactivá **Allow new users to sign up** y guardá. Las cuentas de los comercios las creás vos desde el panel.

### 5. Función que crea los usuarios de los comercios
1. **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nombre: `admin-users` (exacto).
3. Borrá el código de ejemplo y pegá el de [`supabase/functions/admin-users/index.ts`](../supabase/functions/admin-users/index.ts).
4. **Deploy function**.

### 6. Copiar las claves para Cloudflare
**Project Settings** → **API** (o **Data API** y **API Keys**). Copiá:
- **Project URL**: `https://xxxx.supabase.co`
- La clave pública: **anon public** o **Publishable key** (`sb_publishable_…`).

La clave **service_role / secret** no se copia en ningún lado: es privada.

## B. Cloudflare

No hace falta cargar variables de entorno: la URL y la clave pública de Supabase ya están en `.env.production`.

### Opción 1 — Workers (la que Cloudflare ofrece por defecto)
1. https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Import a repository**.
2. Elegí **APKDELIVERY**.
3. Project name: `apkdelivery`. Build command: `npm run build`. Deploy command: `npx wrangler deploy` (viene así por defecto).
4. **Create and deploy**. La dirección queda como `https://apkdelivery.TU-USUARIO.workers.dev`.

### Opción 2 — Pages
1. **Workers & Pages** → **Create** → pestaña o enlace **Pages** → **Connect to Git** → **APKDELIVERY**.
2. Build command: `npm run build`. Build output directory: `dist`.
3. **Save and Deploy**. La dirección queda como `https://apkdelivery.pages.dev`.

Cada vez que se sube un cambio a `main`, Cloudflare publica solo.

## C. Primera prueba

1. Entrá a `https://TU-SITIO/login` con tu usuario de administrador.
2. **Nuevo cliente** → plantilla **Gastronomía**, link `pizzeria-demo`, con productos de ejemplo. Esa es la tienda que muestra la página principal.
3. Abrí `https://TU-SITIO/pizzeria-demo` en tu celular y hacé un pedido de prueba.
4. Entrá a su panel para ver el pedido (pasala a Premium desde su ficha para ver el tablero).

## D. Respaldos y keepalive (opcional, recomendado)

En GitHub: repositorio → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:
- `SUPABASE_URL` y `SUPABASE_ANON_KEY`: mantienen el plan gratuito activo.
- `SUPABASE_DB_URL`: en Supabase, botón **Connect** → *Session pooler* → URI, con tu contraseña de la base. Activa el respaldo semanal.

## Si algo falla

- **La web muestra "Modo demo"**: revisá que `.env.production` tenga la URL y la clave pública del proyecto.
- **Falla el build en Cloudflare**: abrí el log del deploy y copiá las últimas líneas.
- **"Email o contraseña incorrectos"**: revisá el paso A.3 (Auto Confirm y el `insert` en profiles).
- **"Tu usuario no tiene un comercio asignado"**: falta el `insert` del paso A.3.
- **Error al crear un cliente nuevo**: revisá que la función se llame exactamente `admin-users` (paso A.5).
