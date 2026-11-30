import type { CSSProperties } from 'react';
import type { FontKey, Theme } from '../../lib/types';

export const FONTS: Record<FontKey, { label: string; css: string }> = {
  moderna: { label: 'Moderna', css: "'Inter', system-ui, sans-serif" },
  clasica: { label: 'Clásica', css: "'Playfair Display', Georgia, serif" },
  redondeada: { label: 'Redondeada', css: "'Nunito', system-ui, sans-serif" },
  condensada: { label: 'Condensada', css: "'Oswald', 'Arial Narrow', sans-serif" },
};

export function themeStyle(t: Theme): CSSProperties {
  return {
    '--brand': t.primary,
    '--brand2': t.secondary,
    '--store-font': FONTS[t.font]?.css ?? FONTS.moderna.css,
  } as CSSProperties;
}
