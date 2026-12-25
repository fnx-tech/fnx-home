import type { FenixStyleId } from '@fenix/ui';

/**
 * One loader per Fenix style: its JS look entry (registers the style) and its CSS, which sits in a file of its own
 * so the build emits one CSS chunk per style and the page fetches only the picked one (FT-N2).
 * Each CSS file imports the style inside `layer(utilities)`, the same layer main.css puts the other looks in (Fenix A3).
 */
export const STYLE_LOADERS: Record<FenixStyleId, () => Promise<unknown>> = {
  soft: () => Promise.all([import('@fenix/ui/look/style-soft'), import('./css/soft.css')]),
  'vintage-soft': () => Promise.all([import('@fenix/ui/look/style-vintage-soft'), import('./css/vintage-soft.css')]),
  'vintage-square': () => Promise.all([import('@fenix/ui/look/style-vintage-square'), import('./css/vintage-square.css')]),
  swiss: () => Promise.all([import('@fenix/ui/look/style-swiss'), import('./css/swiss.css')]),
  eink: () => Promise.all([import('@fenix/ui/look/style-eink'), import('./css/eink.css')]),
  organic: () => Promise.all([import('@fenix/ui/look/style-organic'), import('./css/organic.css')]),
  zero: () => Promise.all([import('@fenix/ui/look/style-zero'), import('./css/zero.css')]),
  glass: () => Promise.all([import('@fenix/ui/look/style-glass'), import('./css/glass.css')]),
  'liquid-glass': () => Promise.all([import('@fenix/ui/look/style-liquid-glass'), import('./css/liquid-glass.css')]),
  neumorphism: () => Promise.all([import('@fenix/ui/look/style-neumorphism'), import('./css/neumorphism.css')]),
  'neumorphism-super': () => Promise.all([import('@fenix/ui/look/style-neumorphism-super'), import('./css/neumorphism-super.css')]),
  skeuomorphism: () => Promise.all([import('@fenix/ui/look/style-skeuomorphism'), import('./css/skeuomorphism.css')]),
  brutalism: () => Promise.all([import('@fenix/ui/look/style-brutalism'), import('./css/brutalism.css')]),
  neubrutalism: () => Promise.all([import('@fenix/ui/look/style-neubrutalism'), import('./css/neubrutalism.css')]),
  pixel: () => Promise.all([import('@fenix/ui/look/style-pixel'), import('./css/pixel.css')]),
  terminal: () => Promise.all([import('@fenix/ui/look/style-terminal'), import('./css/terminal.css')]),
};

/** The JS look entries only, no CSS: they register each style's name and family so the picker can list them all. */
export const STYLE_LOOK_LOADERS: Record<FenixStyleId, () => Promise<unknown>> = {
  soft: () => import('@fenix/ui/look/style-soft'),
  'vintage-soft': () => import('@fenix/ui/look/style-vintage-soft'),
  'vintage-square': () => import('@fenix/ui/look/style-vintage-square'),
  swiss: () => import('@fenix/ui/look/style-swiss'),
  eink: () => import('@fenix/ui/look/style-eink'),
  organic: () => import('@fenix/ui/look/style-organic'),
  zero: () => import('@fenix/ui/look/style-zero'),
  glass: () => import('@fenix/ui/look/style-glass'),
  'liquid-glass': () => import('@fenix/ui/look/style-liquid-glass'),
  neumorphism: () => import('@fenix/ui/look/style-neumorphism'),
  'neumorphism-super': () => import('@fenix/ui/look/style-neumorphism-super'),
  skeuomorphism: () => import('@fenix/ui/look/style-skeuomorphism'),
  brutalism: () => import('@fenix/ui/look/style-brutalism'),
  neubrutalism: () => import('@fenix/ui/look/style-neubrutalism'),
  pixel: () => import('@fenix/ui/look/style-pixel'),
  terminal: () => import('@fenix/ui/look/style-terminal'),
};
