// FT-T1: the app reads and writes device data only through the device store (src/platform/store/).
// Any other source file that touches browser storage directly is a finding.
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '!../../src/**/*.test.{ts,tsx}', '!../../src/platform/store/**'], {
  eager: true,
  query: '?raw',
  import: 'default',
});
const DIRECT = /\b(localStorage|sessionStorage|indexedDB)\b/;

describe('FT-T1 device data goes through the store', () => {
  it('no file outside src/platform/store touches browser storage directly', () => {
    const findings = Object.entries(sources)
      .filter(([, text]) => DIRECT.test(text))
      .map(
        ([path]) =>
          `${path.replace('../../', '')} touches browser storage directly. Device data goes through the device store (FT-T1): use deviceStore or useStoredValue from src/platform/store.`,
      );
    expect(findings).toEqual([]);
  });

  it('scans the source (a check that reads nothing proves nothing)', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(0);
  });
});
