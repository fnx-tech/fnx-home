import { FENIX_STYLE_IDS } from '@fenix/ui';
import {
  assertClean,
  checkCitations,
  checkColourLiterals,
  checkCopiedSource,
  checkFixedPixels,
  checkHardcodedText,
  checkLooks,
  checkManualMemo,
  checkMissingKeys,
  checkNames,
  checkNativeTitle,
  checkOffScaleSizes,
  checkPhysicalSides,
  checkRawControls,
  checkScreenSize,
  checkStackingOrder,
  checkStyleOverride,
  checkTextStyling,
  checkTypeEscapes,
  type Messages,
} from '@fenix/ui/app-checks';
import { describe, it } from 'vitest';

const SCAN = { root: 'src' };

// The app's own words files; Fenix is linked from its own folder and reached through node_modules/, outside the scanned root.
const words = import.meta.glob<Messages>('../../src/words/*.json', { eager: true, import: 'default' });
const messages = {
  en: words['../../src/words/en.json'],
  ar: words['../../src/words/ar.json'],
};

// The visitor picks the style at run time and each style loads when picked (FT-N2 a), so every Fenix style counts as used (A3).
describe('Fenix app checks', () => {
  it('has no hard-coded text', () => assertClean(checkHardcodedText(SCAN)));
  it('has every key in English and Arabic', () => assertClean(checkMissingKeys({ messages, languages: ['en', 'ar'] })));
  it('sets layout only on Fenix parts (U2)', () => assertClean(checkStyleOverride(SCAN)));
  it('loads only the looks it uses (A3)', () => assertClean(checkLooks({ ...SCAN, used: { styles: [...FENIX_STYLE_IDS] } })));
  it('cites rules that exist (A1)', () => assertClean(checkCitations({ ...SCAN, rulesFiles: ['../docs/architecture/fnx-home-rules.md'] })));
  it('names files by the rules (F2, F3)', () => assertClean(checkNames(SCAN)));
  it('has no type escapes (T4)', () => assertClean(checkTypeEscapes(SCAN)));
  it('has no manual memo (K5)', () => assertClean(checkManualMemo(SCAN)));
  it('holds no copied Fenix UI source', () => assertClean(checkCopiedSource(SCAN)));
  it('takes colours only from brand roles (B1)', () => assertClean(checkColourLiterals(SCAN)));
  it('uses logical sides (B2)', () => assertClean(checkPhysicalSides(SCAN)));
  it('has no fixed pixels (B3)', () => assertClean(checkFixedPixels(SCAN)));
  it('has no hand-picked rem or em sizes (B3)', () => assertClean(checkOffScaleSizes(SCAN)));
  it('sets text through Text (B4)', () => assertClean(checkTextStyling(SCAN)));
  it('has no plain HTML controls (X1)', () => assertClean(checkRawControls(SCAN)));
  it('has no native title tooltips (X1)', () => assertClean(checkNativeTitle(SCAN)));
  it('reads screen size from the library (B5)', () => assertClean(checkScreenSize(SCAN)));
  it('stacks from named layers (B6)', () => assertClean(checkStackingOrder(SCAN)));
});
