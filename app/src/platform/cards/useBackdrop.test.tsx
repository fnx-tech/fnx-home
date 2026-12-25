import { FenixAppProvider } from '@fenix/ui';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CardFace } from './CardFace';
import { type BackdropTone, backdropFit, OnBackdrop, publishBackdrop, resetBackdrop } from './useBackdrop';

afterEach(() => {
  cleanup();
  resetBackdrop();
});

/** A card's text under `surface`, with the background published as `tone` and the page light or dark. */
function face(
  surface: string,
  tone: BackdropTone | undefined,
  pageDark: boolean,
  options: { face?: 'card' | 'none'; textOnPage?: boolean } = {},
) {
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <CardFace face={options.face ?? 'none'} surface={surface} textOnPage={options.textOnPage ?? false}>
        <span>words</span>
      </CardFace>
    </FenixAppProvider>,
  );
  act(() => publishBackdrop({ tone, pageDark }));
  return screen.getByText('words');
}

describe('backdropFit', () => {
  it.each([
    ['dark', false, 'dark'],
    ['dark', true, 'none'],
    ['light', false, 'none'],
    ['light', true, 'halo'],
    [undefined, false, 'halo'],
    [undefined, true, 'halo'],
  ] as const)('a %s background on a page dark=%s needs %s', (tone, pageDark, fit) => {
    expect(backdropFit({ tone, pageDark })).toBe(fit);
  });
});

describe('the plate under text on the background', () => {
  it.each([
    ['light', false],
    ['dark', false],
    ['light', true],
    [undefined, false],
  ] as const)('sits under the text for a %s background on a page dark=%s, in Fenix card tokens', (tone, pageDark) => {
    const plate = face('default', tone, pageDark, { textOnPage: true }).closest('[data-backdrop-plate]');
    expect(plate).toHaveClass('bg-cards-surface', 'backdrop-cards', 'rounded-cards-lg');
  });

  it('takes the layout classes it is given instead of filling the parent', () => {
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <OnBackdrop plate="w-fit px-3">
          <span>title</span>
        </OnBackdrop>
      </FenixAppProvider>,
    );
    const plate = screen.getByText('title').closest('[data-backdrop-plate]');
    expect(plate).toHaveClass('w-fit', 'px-3');
    expect(plate).not.toHaveClass('size-full');
  });

  it('is not drawn under transparent, and not by plate={false}', () => {
    expect(face('transparent', 'light', false).closest('[data-backdrop-plate]')).toBeNull();
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <OnBackdrop plate={false}>
          <span>bare</span>
        </OnBackdrop>
      </FenixAppProvider>,
    );
    expect(screen.getByText('bare').closest('[data-backdrop-plate]')).toBeNull();
  });

  it('is not drawn for a card with a solid surface', () => {
    expect(face('solid', 'dark', false, { textOnPage: true }).closest('[data-backdrop-plate]')).toBeNull();
  });
});

describe('text straight on the background', () => {
  it("takes Fenix's dark tokens under Transparent when a light page has a dark background", () => {
    const text = face('transparent', 'dark', false);
    const scope = text.closest('[data-backdrop-fit]');
    expect(scope).toHaveAttribute('data-backdrop-fit', 'dark');
    expect(scope).toHaveClass('dark');
    // A nested provider under `.dark` carries the page's brand and style, so every Fenix token inside is the dark one.
    const provider = text.closest('[data-fenix-brand]');
    expect(provider).toHaveAttribute('data-fenix-brand', 'fenix');
    expect(provider).toHaveAttribute('data-fenix-style', 'soft');
    expect(scope?.contains(provider ?? null)).toBe(true);
    expect(text.closest('.text-text')).not.toBeNull();
  });

  it('gives the light text the halo in the dark theme, for where the background is lighter than its one tone', () => {
    const text = face('transparent', 'dark', false);
    const halo = text.closest('[class*="text-shadow"]');
    expect(halo?.className).toContain('rgb(var(--background))');
    expect(text.closest('[data-fenix-brand]')?.contains(halo ?? null)).toBe(true);
  });

  it('does the same for a face:card card under Transparent', () => {
    expect(face('transparent', 'dark', false, { face: 'card' }).closest('[data-backdrop-fit]')).toHaveClass('dark');
  });

  it("keeps the page's tokens when the background already suits them", () => {
    expect(face('transparent', 'light', false).closest('[data-backdrop-fit]')).toBeNull();
    cleanup();
    expect(face('transparent', 'dark', true).closest('[data-backdrop-fit]')).toBeNull();
  });

  it('gets a halo in the page background token when a dark page has a light background, or the tone is unknown', () => {
    const scope = face('transparent', 'light', true).closest('[data-backdrop-fit]');
    expect(scope).toHaveAttribute('data-backdrop-fit', 'halo');
    expect(scope?.className).toContain('rgb(var(--background))');
    expect(scope).not.toHaveClass('dark');
    cleanup();
    expect(face('transparent', undefined, false).closest('[data-backdrop-fit]')).toHaveAttribute('data-backdrop-fit', 'halo');
  });

  it('never fits a card on its plate under Default, whatever the tone, and nothing under Solid or a colour', () => {
    for (const [tone, pageDark] of [
      ['dark', false],
      ['light', true],
      [undefined, false],
      [undefined, true],
    ] as const) {
      expect(face('default', tone, pageDark, { textOnPage: true }).closest('[data-backdrop-fit]')).toBeNull();
      cleanup();
    }
    expect(face('default', 'dark', false).closest('[data-backdrop-fit]')).toBeNull();
    cleanup();
    expect(face('solid', 'dark', false, { textOnPage: true }).closest('[data-backdrop-fit]')).toBeNull();
    cleanup();
    expect(face('oklch(0.7 0.1 200)', 'dark', false, { textOnPage: true }).closest('[data-backdrop-fit]')).toBeNull();
  });

  it('follows the background when its tone changes', () => {
    const text = face('transparent', 'dark', false);
    expect(text.closest('[data-backdrop-fit]')).toHaveClass('dark');
    act(() => publishBackdrop({ tone: 'light', pageDark: false }));
    expect(screen.getByText('words').closest('[data-backdrop-fit]')).toBeNull();
  });
});
