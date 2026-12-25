import { themeMessage } from '../../platform/widgets/bridge';
import type { ThemeMessage } from '../../platform/widgets/types';

/** One probe element for each variable of `messages.json`, styled by the page's own roles so the values are the colours the visitor sees. */
const PROBES: readonly {
  variable: string;
  className: string;
  property: 'color' | 'backgroundColor' | 'borderTopColor' | 'borderTopLeftRadius';
}[] = [
  { variable: '--fnx-color-background', className: 'bg-cards-surface', property: 'backgroundColor' },
  { variable: '--fnx-color-text', className: 'text-text', property: 'color' },
  { variable: '--fnx-color-muted', className: 'text-text-muted', property: 'color' },
  { variable: '--fnx-color-accent', className: 'bg-primary', property: 'backgroundColor' },
  { variable: '--fnx-color-border', className: 'border border-cards-line', property: 'borderTopColor' },
  { variable: '--fnx-radius', className: 'rounded-cards-2xl', property: 'borderTopLeftRadius' },
];

/** The page's look as the frame's theme message: light or dark, and the values of the listed variables that the page resolves. */
export function readPageTheme(): ThemeMessage {
  const root = document.documentElement;
  const variables: Record<string, string> = {};
  const font = getComputedStyle(root).fontFamily;
  if (font) variables['--fnx-font-family'] = font;
  const holder = document.createElement('div');
  holder.className = 'hidden';
  const probes = PROBES.map((probe) => {
    const element = document.createElement('div');
    element.className = probe.className;
    holder.append(element);
    return { probe, element };
  });
  document.body.append(holder);
  for (const { probe, element } of probes) {
    const value = getComputedStyle(element)[probe.property];
    if (value) variables[probe.variable] = value;
  }
  holder.remove();
  return themeMessage(root.classList.contains('dark') ? 'dark' : 'light', variables);
}
