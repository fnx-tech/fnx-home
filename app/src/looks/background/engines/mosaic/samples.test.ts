import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { engine } from './engine';
import { SAMPLE_CREDITS, SAMPLE_URLS } from './samples';

describe('the sample photos', () => {
  it('are 24, each with a shipped file, an Unsplash photo page and a photographer profile', () => {
    expect(SAMPLE_CREDITS).toHaveLength(24);
    expect(new Set(SAMPLE_CREDITS.map((credit) => credit.file)).size).toBe(24);
    for (const credit of SAMPLE_CREDITS) {
      expect(existsSync(resolve(__dirname, '../../../../../public/mosaic-samples', credit.file)), credit.file).toBe(true);
      expect(credit.page, credit.file).toMatch(/^https:\/\/unsplash\.com\/photos\//);
      expect(credit.profile, credit.file).toMatch(/^https:\/\/unsplash\.com\/@/);
      expect(credit.photographer.length, credit.file).toBeGreaterThan(0);
    }
    expect(SAMPLE_URLS).toHaveLength(24);
  });

  it('keep the mosaic from ever being empty', () => {
    expect(engine.isEmpty).toBeUndefined();
  });
});
