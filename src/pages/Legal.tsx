import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAsync } from '../components/ui';

// Textos base. Antes de cobrar conviene que los revise un profesional y sumar
// razón social y CUIT del titular.
export default function Legal({ kind }: { kind: 'terminos' | 'privacidad' }) {
  const { data } = useAsync(() => api.getPlatform(), []);
  const brand = data?.brandName || 'Geskko';
  const email = data?.contactEmail || '';
  const contact = email ? <a href={`mailto:${email}`}>{email}</a> : 'los medios de contacto publicados en el sitio';
  const updated = '3 de diciembre de 2026';
  return (
    <div className="legal">
      <Link to="/" className="link-btn small">
        <ArrowLeft /> Volver
      </Link>
      {kind === 'terminos' ? (
        <>
          <h1>Términos y condiciones</h1>
          <p className="muted small">Última actualización: {updated}</p>
          <h2>1. El servicio</h2>
          <p>
            {brand} ofrece a comercios y emprendimientos (“el Comercio”) una tienda online con su marca, un panel para administrarla y la recepción de pedidos armados por WhatsApp. {brand} no vende productos: cada pedido es una relación directa entre
            el Comercio y su cliente.
          </p>
          <h2>2. Planes y pagos</h2>
          <p>
            El servicio se contrata por mes, según el plan elegido (Básico o Premium) y los precios publicados al momento de contratar. Cada pago extiende el servicio por el período indicado en el panel. La instalación inicial, si corresponde, se
            abona una sola vez.
          </p>
          <h2>3. Falta de pago</h2>
          <p>
            Si la cuota vence, la tienda sigue funcionando durante un período de gracia. Pasado ese período, la tienda se pausa y muestra “temporalmente no disponible”. No se borra ningún dato: vuelve a funcionar al registrarse el pago.
          </p>
          <h2>4. Responsabilidades del Comercio</h2>
          <p>
            El Comercio es responsable de los productos, precios, fotos, textos, stock, entregas, cobros y facturación a sus clientes, y de cumplir las normas que apliquen a su actividad, incluida la defensa del consumidor.
          </p>
          <h2>5. Disponibilidad</h2>
          <p>
            Trabajamos para que el servicio esté disponible siempre, pero puede haber interrupciones por mantenimiento o por fallas de proveedores externos (alojamiento, WhatsApp, medios de pago). {brand} no es responsable por pedidos que no
            lleguen por causas ajenas.
          </p>
          <h2>6. Baja</h2>
          <p>El Comercio puede pedir la baja en cualquier momento. Sus datos se conservan 90 días por si quiere volver y después se eliminan, salvo los que debamos guardar por obligación legal.</p>
          <h2>7. Cambios</h2>
          <p>Podemos actualizar estos términos. Si el cambio es importante, lo avisamos con anticipación por WhatsApp o email.</p>
          <h2>8. Contacto</h2>
          <p>Por cualquier consulta escribinos a {contact}.</p>
        </>
      ) : (
        <>
          <h1>Política de privacidad</h1>
          <p className="muted small">Última actualización: {updated}</p>
          <p>
            Esta política explica qué datos personales tratamos y cómo, conforme a la Ley 25.326 de Protección de Datos Personales de la República Argentina.
          </p>
          <h2>1. Qué datos tratamos</h2>
          <p>
            <strong>De los comercios:</strong> nombre del comercio, email y contraseña de acceso, WhatsApp, dirección y los datos de pago de la cuota.
            <br />
            <strong>De los clientes que hacen pedidos:</strong> solo lo necesario para el pedido: nombre, teléfono, dirección de entrega (si eligen envío), productos elegidos, medio de pago y notas.
          </p>
          <h2>2. Para qué los usamos</h2>
          <p>
            Para que el pedido llegue al comercio, para que el comercio pueda prepararlo, entregarlo y avisar su estado, y para administrar la cuenta y los cobros de {brand}. No vendemos ni cedemos datos a terceros con fines comerciales.
          </p>
          <h2>3. Quién los ve</h2>
          <p>
            Los datos de cada pedido los ve solo el comercio al que se le hizo el pedido. Se guardan en servidores de proveedores de infraestructura con medidas de seguridad, y cada comercio accede únicamente a su información.
          </p>
          <h2>4. Tus derechos</h2>
          <p>
            Podés pedir acceso, rectificación, actualización o supresión de tus datos escribiendo a {contact}. Respondemos dentro de los plazos de la Ley 25.326. La Agencia de Acceso a la Información Pública, órgano de control de la ley, atiende
            las denuncias por incumplimiento de las normas de protección de datos personales.
          </p>
          <h2>5. Cuánto tiempo los guardamos</h2>
          <p>Mientras el comercio tenga la cuenta activa y hasta 90 días después de la baja, salvo obligación legal de conservarlos más tiempo.</p>
          <h2>6. Cookies y almacenamiento</h2>
          <p>Usamos el almacenamiento del navegador para recordar tu carrito y tus datos de entrega en ese dispositivo. No usamos cookies de publicidad.</p>
        </>
      )}
    </div>
  );
}
