import { TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { card } from './card';
import { EmbedOptionsPart } from './EmbedOptionsPart';
import { embedMenu } from './menu';
import { DEFAULT_OPTIONS, type EmbedOptions, embedAddress, readOptions, SANDBOX } from './options';
import ar from './words/ar.json';
import en from './words/en.json';

const words = { en, ar } as const;
const tOf = (lang: 'en' | 'ar') => (key: string) => (words[lang] as Record<string, string>)[key] ?? key;

function show(
  options: EmbedOptions,
  extra: { openOptions?: () => void; preview?: boolean } & Pick<CardBox, 'surface' | 'surfaceColor'> = {},
) {
  return render(
    <TooltipProvider>
      {card.render({ w: 6, h: 4, size: undefined, t: tOf('en'), language: 'en', options, id: 'embed', ...extra })}
    </TooltipProvider>,
  );
}

/** The card face is lazy: draw it once so the tests below read it straight away. */
beforeAll(async () => {
  show(DEFAULT_OPTIONS);
  await waitFor(() => expect(screen.getByText('No page set yet')).toBeInTheDocument(), { timeout: 15000 });
  cleanup();
}, 20000);
afterEach(cleanup);

describe('embedAddress', () => {
  it('takes any https address', () => {
    expect(embedAddress({ address: 'https://example.org/x' })).toBe('https://example.org/x');
    expect(embedAddress({ address: 'https://calendar.google.com/calendar/embed?src=a%40b.com' })).toBeDefined();
  });
  it('refuses http, javascript, junk and empty', () => {
    expect(embedAddress({ address: 'http://example.org' })).toBeUndefined();
    expect(embedAddress({ address: 'javascript:alert(1)' })).toBeUndefined();
    expect(embedAddress({ address: 'not an address' })).toBeUndefined();
    expect(embedAddress({ address: '' })).toBeUndefined();
  });
});

describe('embed card', () => {
  it('the empty state asks for an address and its button opens the options', () => {
    const openOptions = vi.fn();
    show(DEFAULT_OPTIONS, { openOptions });
    expect(screen.getByText('No page set yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Set the address' }));
    expect(openOptions).toHaveBeenCalledTimes(1);
  });

  it('hides the button where the options cannot open, and never frames in the gallery preview', () => {
    show({ preset: 'custom', address: 'https://example.org', name: '' }, { preview: true });
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('frames a valid address with the one sandbox, no referrer, lazy loading and a title', () => {
    show({ preset: 'calendar', address: 'https://calendar.google.com/calendar/embed?src=x', name: 'Work' });
    const frame = document.querySelector('iframe');
    expect(frame?.getAttribute('title')).toBe('Work');
    expect(frame?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame?.getAttribute('loading')).toBe('lazy');
    expect(frame?.getAttribute('sandbox')).toBe(SANDBOX);
    expect(frame?.getAttribute('sandbox')).not.toContain('allow-top-navigation');
    expect(frame?.getAttribute('src')).toContain('calendar.google.com/calendar/embed');
  });

  it('is free-size, and its frame ignores the pointer while the grid is in edit mode', () => {
    expect(card.freeResize).toEqual({ minW: 4, maxW: 20, minH: 3, maxH: 12 });
    show({ preset: 'calendar', address: 'https://calendar.google.com/calendar/embed?src=x', name: '' });
    expect(document.querySelector('iframe')?.className).toContain('[.fenix-anchor-grid--editing_&]:pointer-events-none');
  });

  it('a preset never restricts: another host is framed', () => {
    show({ preset: 'calendar', address: 'https://example.org/page', name: '' });
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe('https://example.org/page');
  });

  it('an address that is not https shows the invalid state, not a frame', () => {
    show({ preset: 'custom', address: 'http://example.org', name: '' });
    expect(screen.getByText("This address can't be shown")).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('always offers Open in new tab for pages that refuse framing', () => {
    show({ preset: 'custom', address: 'https://example.org/x', name: '' });
    const [link] = screen.getAllByRole('link', { name: 'Open in new tab' });
    expect(link?.getAttribute('href')).toBe('https://example.org/x');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('says in one sentence, beneath every frame, that the page may refuse to be shown, with a button that opens it in a tab', () => {
    show({ preset: 'custom', address: 'https://example.org/x', name: '' });
    expect(screen.getByText('Blank or showing an error? This page may not allow being shown here.')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Open in new tab' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['https://example.org/x', 'https://example.org/x']);
    expect(links.every((link) => link.getAttribute('target') === '_blank')).toBe(true);
  });

  it('has the sentence in Arabic too', () => {
    expect(ar['card.embed.blocked']).toBeTruthy();
  });
});

describe('embed card: one frame under each surface', () => {
  const page: EmbedOptions = { preset: 'custom', address: 'https://example.org/x', name: 'Example' };
  const surfaces = [
    ['Default', undefined, undefined],
    ['Solid', 'solid', undefined],
    ['Transparent', 'transparent', undefined],
    ['Colour', 'color', 'rgb(var(--palette-rose-soft))'],
  ] as const;

  it("takes the look's Card frame, edge to edge", () => {
    expect(card.face).toBe('card');
    expect(card.facePadding).toBe('none');
  });

  describe.each(surfaces)('%s', (_name, surface, surfaceColor) => {
    it('with an address, the page sits directly in the card: no bezel, no screen, no dashed edge', () => {
      const { container } = show(page, { surface, surfaceColor });
      expect(container.querySelector('[data-part="bezel"], [data-part="screen"]')).toBeNull();
      expect(container.querySelector('.border-dashed')).toBeNull();
      expect(container.querySelector('iframe')?.parentElement?.parentElement?.className).not.toMatch(/border|bg-|shadow/);
    });

    it('with no address, the empty state sits directly in the card: no bezel, no screen', () => {
      const { container } = show(DEFAULT_OPTIONS, { surface, surfaceColor });
      expect(container.querySelector('[data-part="bezel"], [data-part="screen"]')).toBeNull();
      expect(within(container).getByText('No page set yet')).toBeInTheDocument();
      expect((container.firstElementChild as HTMLElement).className).not.toMatch(/border|bg-|shadow|p-/);
    });
  });
});

describe('the empty state in a small box', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the title and the button that fit whole and drops the description', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 30 } as DOMRect);
    show(DEFAULT_OPTIONS, { openOptions: () => {} });
    expect(screen.getByText('No page set yet')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Set the address' })).toBeInTheDocument();
    expect(screen.getByText(/Set the address of the page/)).not.toBeVisible();
  });
});

describe('stored options that are not well formed', () => {
  it('reads each field that is missing or of the wrong kind as its default', () => {
    expect(readOptions(undefined)).toEqual(DEFAULT_OPTIONS);
    expect(readOptions({ preset: 'zzz', address: 4, name: null })).toEqual(DEFAULT_OPTIONS);
    expect(readOptions({ preset: 'onedrive', address: 'https://a.example', name: 'N' })).toEqual({
      preset: 'onedrive',
      address: 'https://a.example',
      name: 'N',
    });
    expect(embedAddress({ address: 4 } as unknown as EmbedOptions)).toBeUndefined();
  });

  it('draws the card and opens its options sheet part on options with no address and an unknown preset', () => {
    show({ preset: 'zzz' } as unknown as EmbedOptions);
    expect(screen.getByText('No page set yet')).toBeInTheDocument();
    cleanup();
    render(
      <EmbedOptionsPart
        value={{ preset: 'zzz' } as unknown as EmbedOptions}
        onChange={vi.fn()}
        t={tOf('en')}
        language="en"
        locked={false}
        openKeys={[]}
      />,
    );
    expect(screen.getByText(/^In Google Calendar open Settings/)).toBeInTheDocument();
  });

  it('opens the right-click menu on missing options', () => {
    const items = embedMenu(
      { options: undefined, t: tOf('en') } as unknown as Parameters<typeof embedMenu>[0],
      { send: vi.fn(), target: {} } as unknown as Parameters<typeof embedMenu>[1],
    );
    expect(items).toEqual([]);
  });
});
