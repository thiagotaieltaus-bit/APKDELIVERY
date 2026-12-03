import type { CSSProperties } from 'react';
import type { ButtonShape, FontKey, Radius, Theme } from '../../lib/types';

/** Tipografías: una para títulos y otra para textos. */
export const FONTS: Record<FontKey, { label: string; head: string; body: string }> = {
  moderna: { label: 'Moderna', head: "'Inter', system-ui, sans-serif", body: "'Inter', system-ui, sans-serif" },
  geometrica: { label: 'Geométrica', head: "'Montserrat', 'Inter', sans-serif", body: "'Montserrat', 'Inter', sans-serif" },
  redondeada: { label: 'Redondeada', head: "'Nunito', system-ui, sans-serif", body: "'Nunito', system-ui, sans-serif" },
  condensada: { label: 'Condensada', head: "'Oswald', 'Arial Narrow', sans-serif", body: "'Inter', system-ui, sans-serif" },
  tecnica: { label: 'Técnica', head: "'Space Grotesk', 'Inter', sans-serif", body: "'Space Grotesk', 'Inter', sans-serif" },
  clasica: { label: 'Clásica', head: "'Playfair Display', Georgia, serif", body: "'Inter', system-ui, sans-serif" },
  elegante: { label: 'Elegante', head: "'Cormorant Garamond', Georgia, serif", body: "'Lora', Georgia, serif" },
  editorial: { label: 'Editorial', head: "'DM Serif Display', Georgia, serif", body: "'Inter', system-ui, sans-serif" },
  manuscrita: { label: 'Manuscrita', head: "'Caveat', cursive", body: "'Nunito', system-ui, sans-serif" },
};

export const THEME_DEFAULTS: Required<Omit<Theme, 'primary' | 'secondary' | 'font' | 'cardStyle' | 'presetId'>> = {
  radius: 'md',
  imageSize: 'm',
  motion: 'subtle',
  surface: 'light',
  hero: 'cover',
  buttons: 'rounded',
};

const RADIUS: Record<Radius, { card: string; sm: string; pill: string }> = {
  none: { card: '0px', sm: '0px', pill: '0px' },
  sm: { card: '8px', sm: '6px', pill: '6px' },
  md: { card: '18px', sm: '12px', pill: '999px' },
  lg: { card: '28px', sm: '16px', pill: '999px' },
};
const BTN: Record<ButtonShape, string> = { square: '2px', rounded: '12px', pill: '999px' };

export function fullTheme(t: Theme): Theme & typeof THEME_DEFAULTS {
  return { ...THEME_DEFAULTS, ...t } as Theme & typeof THEME_DEFAULTS;
}

export function themeStyle(t: Theme): CSSProperties {
  const f = fullTheme(t);
  const r = RADIUS[f.radius] ?? RADIUS.md;
  const font = FONTS[f.font] ?? FONTS.moderna;
  return {
    '--brand': f.primary,
    '--brand2': f.secondary,
    '--store-font': font.body,
    '--store-head': font.head,
    '--r-card': r.card,
    '--r-sm': r.sm,
    '--r-pill': r.pill,
    '--r-btn': BTN[f.buttons] ?? BTN.rounded,
    '--on-brand': inkFor(f.primary),
    '--on-brand2': inkFor(f.secondary),
  } as CSSProperties;
}

export function themeClass(t: Theme): string {
  const f = fullTheme(t);
  return `store surface-${f.surface} motion-${f.motion} hero-${f.hero} img-${f.imageSize}`;
}

/** Negro o blanco según qué se lea mejor sobre ese color. */
export function inkFor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? '#111111' : '#ffffff';
}
