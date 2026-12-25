import { useEffect } from 'react';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { type BrandTokens, isHexColour, tokensFor } from './brandColour';
import { BRAND_ROLES, BRAND_STORE_KEY, BRAND_STORE_VERSION, type BrandOverrides, type BrandRole } from './brandIds';

export const BRAND_STYLE_ID = 'look-brand-overrides';

export interface UseBrandOverridesOptions {
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

export interface UseBrandOverridesReturn {
  overrides: BrandOverrides;
  setColour: (role: BrandRole, hex: string) => void;
  /** Back to the Fenix brand: forgets every pick. */
  reset: () => void;
}

/** Keeps only the roles whose stored value is a usable colour. */
function cleaned(value: unknown): BrandOverrides {
  const result: BrandOverrides = {};
  if (typeof value !== 'object' || value === null) return result;
  for (const role of BRAND_ROLES) {
    const colour = (value as Record<string, unknown>)[role];
    if (isHexColour(colour)) result[role] = colour.toLowerCase();
  }
  return result;
}

/**
 * One rule that beats the brand block: Fenix sets its tokens on the provider's wrapper, so a value on the page root
 * would never reach it (the same way the Fenix playground applies its overrides).
 */
export function brandCss(overrides: BrandOverrides): string {
  const tokens: BrandTokens[] = BRAND_ROLES.flatMap((role) => {
    const hex = overrides[role];
    return hex ? [tokensFor(role, hex)] : [];
  });
  if (tokens.length === 0) return '';
  const lines = (map: Record<string, string>) =>
    Object.entries(map)
      .map(([name, value]) => `  --${name}: ${value} !important;`)
      .join('\n');
  const text = (pick: 'lightText' | 'darkText') => tokens.map((one) => `  --${one.role}-text: ${one[pick]} !important;`).join('\n');
  const shared = lines(Object.assign({}, ...tokens.map((one) => one.shared)));
  return [
    `:root, [data-fenix-brand] {\n${shared}\n${text('lightText')}\n}`,
    `.dark, .dark [data-fenix-brand] {\n${text('darkText')}\n}`,
  ].join('\n');
}

/** The visitor's primary, secondary and accent colours, kept on the device and applied as Fenix token variables on the page. */
export function useBrandOverrides({ store }: UseBrandOverridesOptions = {}): UseBrandOverridesReturn {
  const { value, setValue, removeValue } = useStoredValue<BrandOverrides>(BRAND_STORE_KEY, {
    version: BRAND_STORE_VERSION,
    store,
  });
  const overrides = cleaned(value);
  const css = brandCss(overrides);

  useEffect(() => {
    let tag = document.getElementById(BRAND_STYLE_ID);
    if (css === '') {
      tag?.remove();
      return;
    }
    if (!tag) {
      tag = document.createElement('style');
      tag.id = BRAND_STYLE_ID;
      document.head.appendChild(tag);
    }
    tag.textContent = css;
  }, [css]);

  return {
    overrides,
    setColour: (role, hex) => setValue((current) => ({ ...cleaned(current), [role]: hex.toLowerCase() })),
    reset: removeValue,
  };
}
