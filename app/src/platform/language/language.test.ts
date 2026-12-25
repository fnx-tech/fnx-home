import { toast } from '@fenix/ui';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ar from '../../words/ar.json';
import en from '../../words/en.json';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { directionOf, LANGUAGES, pickLanguage } from './languages';
import { useLanguage } from './useLanguage';
import { createWordSource } from './wordSource';
import { createLanguageCatalog, languageCatalog } from './words';

vi.mock('@fenix/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@fenix/ui')>();
  return { ...actual, toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }) };
});

function newStore() {
  return createDeviceStore(createMemoryBackend());
}

describe('language', () => {
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('lang');
    document.documentElement.removeAttribute('dir');
  });

  it('switching to Arabic sets dir="rtl" and lang="ar"', () => {
    const store = newStore();
    const { result } = renderHook(() => useLanguage({ store, preferred: ['en-US'] }));
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    expect(document.documentElement).toHaveAttribute('dir', 'ltr');

    act(() => result.current.setLanguage('ar'));

    expect(result.current.language).toBe('ar');
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(result.current.t('layout.done')).toBe('تم');
  });

  it('reads the saved choice back on the next start', () => {
    const store = newStore();
    const first = renderHook(() => useLanguage({ store, preferred: ['en'] }));
    act(() => first.result.current.setLanguage('ar'));
    first.unmount();
    document.documentElement.removeAttribute('lang');

    const second = renderHook(() => useLanguage({ store, preferred: ['en'] }));
    expect(second.result.current.language).toBe('ar');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });

  it('starts from the browser language when nothing is saved, else English', () => {
    expect(pickLanguage(['fr-FR', 'ar-EG', 'en'])).toBe('ar');
    expect(pickLanguage(['fr-FR'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
    const { result } = renderHook(() => useLanguage({ store: newStore(), preferred: ['ar-IQ'] }));
    expect(result.current.language).toBe('ar');
  });

  it('tells the visitor, in the language they still read, when the chosen language cannot load', async () => {
    await languageCatalog.load('ar');
    const store = newStore();
    store.write('language', 'ar', 1);
    const { result } = renderHook(() => useLanguage({ store, preferred: ['en'] }));
    vi.spyOn(languageCatalog, 'load').mockRejectedValue(new Error('offline'));
    act(() => result.current.setLanguage('fr'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('تعذّر تحميل هذه اللغة. حاول مرة أخرى.'));
    expect(result.current.language).toBe('ar');
    vi.restoreAllMocks();
  });

  it('lets only the last pick count when an earlier one is still loading', async () => {
    await languageCatalog.load('ar');
    const store = newStore();
    store.write('language', 'ar', 1);
    const { result } = renderHook(() => useLanguage({ store, preferred: ['en'] }));
    await languageCatalog.load('en');
    vi.mocked(toast.error).mockClear();
    const slow: { finish: () => void; fail: () => void }[] = [];
    const load = vi.spyOn(languageCatalog, 'load').mockImplementation(
      (code) =>
        new Promise<void>((resolve, reject) => {
          if (code === 'en') resolve();
          else slow.push({ finish: resolve, fail: () => reject(new Error('offline')) });
        }),
    );
    vi.spyOn(languageCatalog, 'isLoaded').mockImplementation((code) => code === 'en');

    act(() => result.current.setLanguage('fr' as 'ar'));
    act(() => result.current.setLanguage('en'));
    expect(result.current.language).toBe('en');
    await act(async () => slow[0]?.finish());
    expect(result.current.language).toBe('en');
    expect(store.read('language', { version: 1 })).toBe('en');
    expect(load).toHaveBeenLastCalledWith('en');

    act(() => result.current.setLanguage('fr' as 'ar'));
    act(() => result.current.setLanguage('en'));
    await act(async () => slow[1]?.fail());
    expect(toast.error).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('says it in English when the visitor reads English', async () => {
    const { result } = renderHook(() => useLanguage({ store: newStore(), preferred: ['en'] }));
    vi.spyOn(languageCatalog, 'load').mockRejectedValue(new Error('offline'));
    act(() => result.current.setLanguage('fr'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This language could not be loaded. Try again.'));
    expect(result.current.language).toBe('en');
    vi.restoreAllMocks();
  });

  it('shows a missing key as the key itself', () => {
    const { result } = renderHook(() => useLanguage({ store: newStore(), preferred: ['en'] }));
    // @ts-expect-error a key that is not in the words files
    expect(result.current.t('no.such.key')).toBe('no.such.key');
  });
});

describe('languages as files', () => {
  const fixture = { 'language.name': 'Français', 'language.direction': 'ltr', 'layout.done': 'Terminé' };
  const rtlFixture = { 'language.name': 'Kurdî', 'language.direction': 'rtl' };
  const makeCatalog = () => {
    const loadFrench = vi.fn(async () => fixture);
    const loadKurdish = vi.fn(async () => rtlFixture);
    const catalog = createLanguageCatalog({ ar: async () => ar, fr: loadFrench, ckb: loadKurdish });
    return { catalog, loadFrench, loadKurdish };
  };

  it('lists a language file with no code change, English first and Arabic next', () => {
    const { catalog } = makeCatalog();
    expect(catalog.codes).toEqual(['en', 'ar', 'ckb', 'fr']);
    expect(catalog.isLanguage('fr')).toBe(true);
    expect(catalog.isLanguage('de')).toBe(false);
    expect(LANGUAGES).toEqual(['en', 'ar']);
  });

  it('falls back to English key by key, including a key the file lacks', async () => {
    const { catalog } = makeCatalog();
    await catalog.load('fr');
    expect(catalog.wordFor('fr', 'layout.done')).toBe('Terminé');
    expect(catalog.wordFor('fr', 'layout.edit')).toBe(en['layout.edit']);
    // @ts-expect-error a key that is in no words file
    expect(catalog.wordFor('fr', 'no.such.key')).toBe('no.such.key');
    // not loaded yet: all English
    expect(catalog.wordFor('ckb', 'layout.done')).toBe(en['layout.done']);
  });

  it('takes the direction and the name from the file', async () => {
    const { catalog } = makeCatalog();
    expect(catalog.directionOf('ckb')).toBe('ltr');
    expect(catalog.nameOf('ckb')).toBeUndefined();
    await catalog.load('ckb');
    expect(catalog.directionOf('ckb')).toBe('rtl');
    expect(catalog.nameOf('ckb')).toBe('Kurdî');
    expect(directionOf('en')).toBe('ltr');
    expect(directionOf('ar')).toBe('rtl');
    expect(languageCatalog.nameOf('ar')).toBe('العربية');
  });

  it('imports a language only when it is asked for, and only once', async () => {
    const { catalog, loadFrench, loadKurdish } = makeCatalog();
    expect(loadFrench).not.toHaveBeenCalled();
    await Promise.all([catalog.load('fr'), catalog.load('fr')]);
    await catalog.load('fr');
    expect(loadFrench).toHaveBeenCalledTimes(1);
    expect(loadKurdish).not.toHaveBeenCalled();
    await expect(catalog.load('de')).rejects.toThrow();
  });

  it('tries again after a load fails', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(fixture);
    const catalog = createLanguageCatalog({ fr: loader });
    await expect(catalog.load('fr')).rejects.toThrow('offline');
    await catalog.load('fr');
    expect(catalog.isLoaded('fr')).toBe(true);
  });

  it('opens with English only: Arabic is a separate load', async () => {
    vi.resetModules();
    const fresh = await import('./words');
    expect(fresh.languageCatalog.isLoaded('en')).toBe(true);
    expect(fresh.languageCatalog.isLoaded('ar')).toBe(false);
    await fresh.languageCatalog.load('ar');
    expect(fresh.languageCatalog.wordFor('ar', 'layout.done')).toBe('تم');
  });

  it("listing the names loads only each language's own file and leaves the wanted language alone", async () => {
    const loadArabicParts = vi.fn(async () => ({ hello: 'مرحبا' }));
    const loadFrenchParts = vi.fn(async () => ({ hello: 'Bonjour' }));
    const loadKurdishParts = vi.fn(async () => ({ hello: 'Silav' }));
    const { catalog, loadFrench, loadKurdish } = makeCatalog();
    const part = createWordSource<Record<string, string>>(
      { hello: 'Hello' },
      { ar: loadArabicParts, fr: loadFrenchParts, ckb: loadKurdishParts },
    );
    await catalog.attach(part);
    await catalog.load('ar');
    loadArabicParts.mockClear();

    await Promise.all([catalog.loadName('fr'), catalog.loadName('ckb')]);
    expect(catalog.nameOf('fr')).toBe('Français');
    expect(catalog.nameOf('ckb')).toBe('Kurdî');
    expect(loadFrench).toHaveBeenCalledTimes(1);
    expect(loadKurdish).toHaveBeenCalledTimes(1);
    expect(loadFrenchParts).not.toHaveBeenCalled();
    expect(loadKurdishParts).not.toHaveBeenCalled();
    expect(catalog.isLoaded('fr')).toBe(false);

    const late = createWordSource<Record<string, string>>(
      { hello: 'Hello' },
      { ar: async () => ({ hello: 'أهلا' }), ckb: async () => ({ hello: 'Slav' }) },
    );
    await catalog.attach(late);
    expect(late.get('ar')).toEqual({ hello: 'أهلا' });
    expect(late.isLoaded('ckb')).toBe(false);
    await catalog.load('fr');
    expect(catalog.isLoaded('fr')).toBe(true);
  });

  it('keeps English and Arabic complete, each naming itself', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    expect(en['language.direction']).toBe('ltr');
    expect(ar['language.direction']).toBe('rtl');
  });
});

describe('words beside their code', () => {
  const english = { hello: 'Hello' };

  it('load(code) brings in the attached sources, and isLoaded waits for them', async () => {
    const catalog = createLanguageCatalog({ ar: async () => ar });
    const loadArabic = vi.fn(async () => ({ hello: 'مرحبا' }));
    const source = createWordSource<Record<string, string>>(english, { ar: loadArabic });
    await catalog.attach(source);
    expect(loadArabic).not.toHaveBeenCalled();
    expect(source.get('ar')).toBe(english);

    expect(catalog.isLoaded('ar')).toBe(false);
    await catalog.load('ar');
    expect(catalog.isLoaded('ar')).toBe(true);
    expect(source.get('ar')).toEqual({ hello: 'مرحبا' });
    expect(source.get('en')).toBe(english);
  });

  it('a source attached late loads the language asked for last, so a lazy module opens in it', async () => {
    const catalog = createLanguageCatalog({ ar: async () => ar });
    await catalog.load('ar');
    const source = createWordSource<Record<string, string>>(english, { ar: async () => ({ hello: 'مرحبا' }) });
    await catalog.attach(source);
    expect(source.get('ar')).toEqual({ hello: 'مرحبا' });
  });

  it('a language the source has no file for counts as loaded and shows English', async () => {
    const source = createWordSource<Record<string, string>>(english, {});
    expect(source.isLoaded('fr')).toBe(true);
    await source.load('fr');
    expect(source.get('fr')).toBe(english);
  });
});
