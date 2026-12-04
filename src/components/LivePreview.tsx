import { ExternalLink, Eye, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PREVIEW_MSG, type PreviewPatch } from '../pages/store/Store';
import { FONTS, fullTheme, inkFor } from '../pages/store/theme';
import type { Theme } from '../lib/types';

/** Teléfono con la tienda real que muestra al instante los cambios sin guardar. */
export function LivePreview({ slug, patch, compact, focusId }: { slug: string; patch: PreviewPatch; compact?: boolean; /** Producto a mostrar (se desplaza hasta él). */ focusId?: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const patchRef = useRef(patch);
  useEffect(() => {
    patchRef.current = patch;
  });
  const send = useCallback(() => {
    ref.current?.contentWindow?.postMessage({ type: PREVIEW_MSG, patch: patchRef.current }, location.origin);
  }, []);
  useEffect(() => {
    send();
  }, [patch, send]);
  const focusRef = useRef(focusId);
  const focus = useCallback(() => {
    if (focusRef.current) ref.current?.contentWindow?.postMessage({ type: `${PREVIEW_MSG}-focus`, id: focusRef.current }, location.origin);
  }, []);
  useEffect(() => {
    focusRef.current = focusId;
    const t = setTimeout(focus, 250);
    return () => clearTimeout(t);
  }, [focusId, focus]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data?.type === `${PREVIEW_MSG}-ready` && e.source === ref.current?.contentWindow) {
        send();
        setTimeout(focus, 400);
      }
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [send, focus]);
  return (
    <div className="live-preview">
      <div className="spread nowrap" style={{ width: '100%' }}>
        <span className="badge ok">
          <span className="dot live" /> Vista previa en vivo
        </span>
        <a className="link-btn small" href={`/${slug}`} target="_blank" rel="noreferrer">
          Abrir tienda <ExternalLink />
        </a>
      </div>
      <div className={`phone-frame ${compact ? 'sm' : ''}`}>
        <PhoneScreen>
          <iframe ref={ref} title="Vista previa de la tienda" src={`/${slug}?preview=1`} />
        </PhoneScreen>
      </div>
      <p className="muted xs" style={{ margin: 0, textAlign: 'center' }}>
        Los cambios se ven acá al instante. Se publican cuando tocás <strong>Guardar</strong>.
      </p>
    </div>
  );
}

/** Ancho real de un celular: la tienda se dibuja igual que en el teléfono del cliente y se achica para entrar. */
export const PHONE_WIDTH = 390;
export function PhoneScreen({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: PHONE_WIDTH, h: 760 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || PHONE_WIDTH, h: el.clientHeight || 760 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const k = size.w / PHONE_WIDTH;
  return (
    <div className="phone-screen" ref={box}>
      <div style={{ width: PHONE_WIDTH, height: size.h / k, transform: `scale(${k})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}

/** Página con panel de vista previa fijo a la derecha (o botón flotante en pantallas chicas). */
export function WithPreview({ children, slug, patch }: { children: ReactNode; slug: string; patch: PreviewPatch }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="with-preview">
      <div className="wp-main">{children}</div>
      <aside className="wp-side">
        <LivePreview slug={slug} patch={patch} />
      </aside>
      <button className="btn primary wp-fab" onClick={() => setOpen(true)}>
        <Eye /> Vista previa
      </button>
      {open && (
        <div className="wp-sheet" role="dialog" aria-label="Vista previa">
          <button className="btn icon wp-close" onClick={() => setOpen(false)} aria-label="Cerrar vista previa">
            <X />
          </button>
          <LivePreview slug={slug} patch={patch} compact />
        </div>
      )}
    </div>
  );
}

/** Miniatura de un estilo: muestra fondo, colores, bordes, letra y diseño de un vistazo. */
export function StyleThumb({ theme }: { theme: Theme }) {
  const t = fullTheme(theme);
  const bg = { light: '#f6f7fa', cream: '#f6efe4', dark: '#0d0f13' }[t.surface];
  const card = { light: '#ffffff', cream: '#fffaf2', dark: '#1d2128' }[t.surface];
  const line = { light: '#e3e6ee', cream: '#e6d8c3', dark: '#2c323c' }[t.surface];
  const text = t.surface === 'dark' ? '#f2f4f7' : t.surface === 'cream' ? '#2b2118' : '#0f172a';
  const r = { none: 0, sm: 3, md: 7, lg: 11 }[t.radius];
  const head = FONTS[t.font]?.head ?? FONTS.moderna.head;
  const items = t.cardStyle === 'compact' ? 6 : t.cardStyle === 'magazine' ? 1 : t.cardStyle === 'list' || t.cardStyle === 'menu' ? 3 : 4;
  const cols = t.cardStyle === 'compact' ? 3 : t.cardStyle === 'grid' ? 2 : 1;
  return (
    <div className="style-thumb" style={{ background: bg, color: text }}>
      <div style={{ height: t.hero === 'compact' ? 16 : 26, background: `linear-gradient(135deg, ${t.primary}, ${t.secondary})` }} />
      <div style={{ padding: '6px 8px 8px', textAlign: t.hero === 'centered' ? 'center' : 'left' }}>
        <div style={{ fontFamily: head, fontWeight: 700, fontSize: 13, lineHeight: 1.1, marginBottom: 6 }}>Mi tienda</div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 4 }}>
          {Array.from({ length: items }, (_, i) =>
            t.cardStyle === 'menu' ? (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4, borderBottom: `1px dashed ${line}`, padding: '2px 0' }}>
                <span style={{ height: 4, width: '45%', background: text, opacity: 0.6, borderRadius: 2 }} />
                <span style={{ flex: 1, borderBottom: `1px dotted ${line}` }} />
                <span style={{ height: 4, width: 14, background: t.primary, borderRadius: 2 }} />
              </div>
            ) : (
              <div key={i} style={{ background: card, borderRadius: r, border: `1px solid ${line}`, overflow: 'hidden', display: t.cardStyle === 'list' ? 'flex' : 'block' }}>
                <div style={{ background: `${t.primary}33`, height: t.cardStyle === 'list' ? 18 : t.cardStyle === 'magazine' ? 30 : { s: 12, m: 16, l: 22 }[t.imageSize], width: t.cardStyle === 'list' ? 18 : '100%' }} />
                <div style={{ padding: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: 1 }}>
                  <span style={{ height: 3, width: '50%', background: text, opacity: 0.5, borderRadius: 2 }} />
                  <span style={{ width: 7, height: 7, borderRadius: t.buttons === 'square' ? 1 : 99, background: t.primary, color: inkFor(t.primary) }} />
                </div>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
