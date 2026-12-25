export const BRAND_STORE_KEY = 'look.brand-overrides';
export const BRAND_STORE_VERSION = 1;

export const BRAND_ROLES = ['primary', 'secondary', 'accent'] as const;
export type BrandRole = (typeof BRAND_ROLES)[number];

/** The colours the visitor picked, as `#rrggbb`; a role missing here follows the Fenix brand. */
export type BrandOverrides = Partial<Record<BrandRole, string>>;
