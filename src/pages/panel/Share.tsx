import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { PageHead } from '../../components/Layout';
import { useToast } from '../../components/ui';
import { usePanel } from './Panel';

export default function Share() {
  const { business: b } = usePanel();
  const toast = useToast();
  const url = `${location.origin}/${b.slug}`;
  const [png, setPng] = useState('');

  useEffect(() => {
    QRCode.toDataURL(url, { width: 1024, margin: 2, color: { dark: b.theme.secondary, light: '#ffffff' }, errorCorrectionLevel: 'M' }).then(setPng);
  }, [url, b.theme.secondary]);

  return (
    <>
      <PageHead title="QR y link" sub="Para la bio de Instagram, los estados de WhatsApp y el mostrador." />
      <div className="card qr-box" style={{ maxWidth: 760 }}>
        {png && <img src={png} alt="Código QR de la tienda" width={240} height={240} />}
        <div className="stack grow" style={{ minWidth: 240 }}>
          <div>
            <div className="muted small">Link de tu tienda</div>
            <div style={{ fontWeight: 700, fontSize: '1.1rem', wordBreak: 'break-all' }}>{url}</div>
          </div>
          <div className="row">
            <button
              className="btn primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  toast('Link copiado');
                } catch {
                  toast('No se pudo copiar', 'bad');
                }
              }}
            >
              Copiar link
            </button>
            {png && (
              <a className="btn" href={png} download={`qr-${b.slug}.png`}>
                Descargar QR
              </a>
            )}
            <a className="btn" href={url} target="_blank" rel="noreferrer">
              Abrir tienda
            </a>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Tus clientes pueden instalar la tienda en el celular como una app: desde el navegador, “Agregar a pantalla de inicio”.
          </p>
        </div>
      </div>
    </>
  );
}
