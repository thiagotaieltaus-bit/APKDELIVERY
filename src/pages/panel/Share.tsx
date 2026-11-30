import { Copy, Download, ExternalLink, Instagram, Smartphone, Store } from 'lucide-react';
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
      <div className="card gradient-border qr-box anim-pop" style={{ maxWidth: 820, padding: '1.5rem' }}>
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
              <Copy className="i-pop" /> Copiar link
            </button>
            {png && (
              <a className="btn" href={png} download={`qr-${b.slug}.png`}>
                <Download className="i-pop" /> Descargar QR
              </a>
            )}
            <a className="btn" href={url} target="_blank" rel="noreferrer">
              <ExternalLink className="i-slide" /> Abrir tienda
            </a>
          </div>
          <div className="stack" style={{ gap: 8, marginTop: 6 }}>
            {[
              [<Instagram key="i" />, 'Ponelo en la bio de Instagram y en tus historias.'],
              [<Store key="s" />, 'Imprimí el QR para el mostrador y las bolsas.'],
              [<Smartphone key="p" />, 'Tus clientes la instalan en el celular: “Agregar a pantalla de inicio”.'],
            ].map(([icon, text], i) => (
              <div key={i} className="row nowrap small">
                <span className="icon-tile sm tone-slate">{icon}</span>
                {text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
