import '@testing-library/jest-dom/vitest';
import { languageCatalog } from './platform/language/words';

// Arabic words load on demand in the app; tests that render in Arabic find them loaded, as they are once the page has opened in Arabic.
await languageCatalog.load('ar');

// jsdom has no matchMedia; Fenix UI reads it for density and motion.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;

// jsdom has no ResizeObserver; the lists inside Fenix's selects and pickers (cmdk) watch their size with it.
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
