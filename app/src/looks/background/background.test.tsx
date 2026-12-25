import 'fake-indexeddb/auto';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { MotionProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { type ComponentType, Suspense, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { getFileUrl, putFile } from '../../platform/store/fileArea';
import { SKY_STORE_KEY, SKY_STORE_VERSION } from '../sky/skyIds';
import { BackgroundDialog } from './BackgroundDialog';
import { BackgroundSection } from './BackgroundSection';
import type { BackgroundLibrary } from './backgroundChoice';
import { type BackgroundSettingsProps, defineBackgroundEngine } from './backgroundEngine';
import { BACKGROUND_ENGINES, DEFAULT_ENGINE, engineWords, findEngine } from './backgroundEngines';
import { BACKGROUND_STORE_KEY, BACKGROUND_STORE_VERSION, type BackgroundState, engineSettings, upgradeBackground } from './backgroundStore';
import { type DayNightValue, engine as dayNight } from './engines/day-night/engine';
import { engine as mosaicEngine } from './engines/mosaic/engine';
import { engine as slideshowEngine } from './engines/slideshow/engine';
import { type StaticValue, engine as staticEngine } from './engines/static/engine';
import { type VideoValue, engine as videoEngine } from './engines/video/engine';
import { LISTED_VIDEOS } from './engines/video/motionbgs';
import { PageBackground } from './PageBackground';
import { useBackground } from './useBackground';

// Wraps the real putFile so a test can read the id it returned.
vi.mock('../../platform/store/fileArea', async (original) => {
  const real = await original<typeof import('../../platform/store/fileArea')>();
  return { ...real, putFile: vi.fn(real.putFile) };
});

// jsdom's Blob and File do not survive fake-indexeddb's copy; Node's do, as the browser's do.
const blobOf = (text: string, type = '') => new NodeBlob([text], { type }) as unknown as Blob;
const fileOf = (text: string, name: string, type: string) => new NodeFile([text], name, { type }) as unknown as File;
const newStore = () => createDeviceStore(createMemoryBackend());
type Store = ReturnType<typeof newStore>;
const stored = (store: Store) => store.read<BackgroundState>(BACKGROUND_STORE_KEY, { version: BACKGROUND_STORE_VERSION });
const saved = (store: Store, id: string) => (stored(store)?.settings[id] as { value: unknown } | undefined)?.value;
const writeState = (store: Store, engine: string, settings: Record<string, unknown>) =>
  store.write(
    BACKGROUND_STORE_KEY,
    { engine, settings: Object.fromEntries(Object.entries(settings).map(([id, value]) => [id, { version: 1, value }])) },
    BACKGROUND_STORE_VERSION,
  );

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn();
  // Radix sliders measure themselves.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
});

describe('the engine registry', () => {
  it('finds every engine folder, each under its own folder name, with no list of engines', () => {
    const ids = BACKGROUND_ENGINES.map((engine) => engine.id);
    expect(ids).toEqual(expect.arrayContaining(['day-night', 'static', 'video']));
    expect(findEngine('static')).toBe(staticEngine);
    expect(findEngine('nope')).toBeUndefined();
    expect(DEFAULT_ENGINE).toBe('day-night');
  });

  it('gives every engine a name and a description in English and Arabic, from its own words', () => {
    for (const engine of BACKGROUND_ENGINES) {
      for (const language of ['en', 'ar'] as const) {
        const t = engineWords(engine.id, language);
        expect(t(engine.nameKey), `${engine.id} ${language}`).not.toBe(engine.nameKey);
        expect(t(engine.descriptionKey), `${engine.id} ${language}`).not.toBe(engine.descriptionKey);
      }
    }
    expect(engineWords('static', 'ar')('name')).toBe('صورة');
  });

  it('marks only the static engine as having light and dark', () => {
    expect([staticEngine.usesColourMode, videoEngine.usesColourMode, dayNight.usesColourMode]).toEqual([true, false, false]);
  });
});

describe('the engine contract', () => {
  it('lists engines by order: static, day-night, video, slideshow, mosaic', () => {
    const orders = Object.fromEntries(BACKGROUND_ENGINES.map((engine) => [engine.id, engine.order]));
    expect(orders).toMatchObject({ static: 10, 'day-night': 20, video: 30 });
    const ids = BACKGROUND_ENGINES.map((engine) => engine.id);
    expect(ids).toEqual([...ids].sort((a, b) => (orders[a] ?? 0) - (orders[b] ?? 0)));
  });

  it("reads an engine's stored settings through its read, and gives defaults when it says undefined", () => {
    const wrap = (engine: { version: number }, value: unknown) => ({ version: engine.version, value });
    expect(engineSettings(dayNight, wrap(dayNight, { scene: 'tigris' }))).toEqual({ scene: 'tigris' });
    expect(engineSettings(dayNight, wrap(dayNight, { scene: 'nope' }))).toEqual(dayNight.defaults);
    expect(engineSettings(dayNight, wrap(dayNight, null))).toEqual(dayNight.defaults);
    expect(engineSettings(staticEngine, wrap(staticEngine, { pictures: 'x' }))).toEqual(staticEngine.defaults);
    expect(engineSettings(staticEngine, wrap(staticEngine, { pictures: [] }))).toEqual({ pictures: [] });
    expect(engineSettings(videoEngine, wrap(videoEngine, {}))).toEqual(videoEngine.defaults);
    expect(engineSettings(videoEngine, wrap(videoEngine, { videos: [] }))).toEqual({ videos: [] });
  });

  it('knows when static, video, slideshow and mosaic have nothing to show', () => {
    expect(staticEngine.isEmpty?.({ pictures: [] })).toBe(true);
    expect(staticEngine.isEmpty?.({ pictures: [{ id: 'p', light: { url: 'https://example.com/a.jpg' } }] })).toBe(false);
    expect(videoEngine.isEmpty?.({ videos: [] })).toBe(true);
    expect(videoEngine.isEmpty?.({ videos: [{ id: 'v', file: 'f' }] })).toBe(false);
    for (const id of ['slideshow', 'mosaic']) {
      const engine = findEngine(id);
      const folder = { id: 'f', name: 'Pics', count: 3 };
      expect(engine?.isEmpty?.({ folder: undefined }), id).toBe(true);
      expect(engine?.isEmpty?.({ folder }), id).toBe(false);
    }
    expect(dayNight.isEmpty).toBeUndefined();
  });
});

describe('settings read from a saved file', () => {
  const wrap = (engine: { version: number }, value: unknown) => ({ version: engine.version, value });
  const folder = { id: 'f', name: 'Pics', count: 3 };

  it('gives the slideshow the default of every field that is not valid and keeps the valid ones', () => {
    const odd = { folder: { id: 7 }, interval: 'weekly', order: 3, pan: 'yes' };
    expect(engineSettings(slideshowEngine, wrap(slideshowEngine, odd))).toEqual(slideshowEngine.defaults);
    expect(engineSettings(slideshowEngine, wrap(slideshowEngine, { folder, interval: '1h', order: 'random', pan: true }))).toEqual({
      folder,
      interval: '1h',
      order: 'random',
      pan: true,
    });
    expect(engineSettings(slideshowEngine, wrap(slideshowEngine, 'text'))).toEqual(slideshowEngine.defaults);
  });

  it('gives the mosaic the default of every field that is not valid and keeps the valid ones', () => {
    const odd = { folder: 'x', ratio: '5:5', size: 'big', interval: 0, grayscale: 1 };
    expect(engineSettings(mosaicEngine, wrap(mosaicEngine, odd))).toEqual(mosaicEngine.defaults);
    expect(
      engineSettings(mosaicEngine, wrap(mosaicEngine, { folder, ratio: '16:9', size: 200, interval: '15m', grayscale: true })),
    ).toEqual({
      folder,
      ratio: '16:9',
      size: 200,
      interval: '15m',
      grayscale: true,
    });
  });

  it('drops the pictures and videos that are not well formed and a current id that is not text', () => {
    const picture = { id: 'p', light: { url: 'https://example.com/a.jpg' } };
    expect(engineSettings(staticEngine, wrap(staticEngine, { current: 4, pictures: [null, { id: 3 }, picture] }))).toEqual({
      pictures: [picture],
    });
    const video = { id: 'v', file: 'f' };
    expect(engineSettings(videoEngine, wrap(videoEngine, { current: {}, videos: [null, { id: 'x' }, video] }))).toEqual({
      videos: [video],
    });
  });
});

describe('the page background fallback', () => {
  const drawPage = (engine: string, settings: Record<string, unknown>) => {
    const store = newStore();
    writeState(store, engine, settings);
    return render(
      <MotionProvider motion="on">
        <PageBackground store={store} />
      </MotionProvider>,
    ).container;
  };

  it('draws the day-night default when static has no picture or video has no video', async () => {
    const drawn = (container: HTMLElement) => waitFor(() => expect(container.querySelector('[data-sky-part]')).not.toBeNull());
    await drawn(drawPage('static', { static: { pictures: [] } }));
    cleanup();
    await drawn(drawPage('video', { video: { videos: [] } }));
    cleanup();
    await drawn(drawPage('slideshow', {}));
  });

  it('keeps the chosen engine when it has something to show', () => {
    const container = drawPage('static', { static: { pictures: [{ id: 'p', light: { url: 'https://example.com/a.jpg' } }] } });
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/a.jpg');
    expect(container.querySelector('[data-sky-part]')).toBeNull();
  });
});

describe('the stored background', () => {
  it('lives at look.background, version 3, and starts on day-night with its defaults', () => {
    expect(BACKGROUND_STORE_KEY).toBe('look.background');
    expect(BACKGROUND_STORE_VERSION).toBe(3);
    const { result } = renderHook(() => useBackground({ store: newStore() }));
    expect(result.current.engineId).toBe('day-night');
    expect(result.current.settingsOf('day-night')).toEqual({ scene: 'astrolabe' });
    expect(result.current.settingsOf('static')).toEqual({ pictures: [] });
  });

  it('carries the old sky choice across as the day-night scene', () => {
    const store = newStore();
    store.write(SKY_STORE_KEY, 'tigris', SKY_STORE_VERSION);
    const { result } = renderHook(() => useBackground({ store }));
    expect(result.current.engineId).toBe('day-night');
    expect(result.current.settingsOf('day-night')).toEqual({ scene: 'tigris' });
  });

  it('upgrades version 2 keeping every picture, video and the scene, and the one in use', () => {
    const library: BackgroundLibrary = {
      current: 'v2',
      pictures: [
        { id: 'p1', light: { url: 'https://example.com/a.jpg' }, dark: { file: 'fd' } },
        { id: 'p2', light: { file: 'fl' } },
      ],
      videos: [
        { id: 'v1', file: 'f1' },
        { id: 'v2', file: 'f2' },
      ],
    };
    const store = newStore();
    store.write(BACKGROUND_STORE_KEY, library, 2);
    const { result } = renderHook(() => useBackground({ store }));
    expect(result.current.engineId).toBe('video');
    expect(result.current.settingsOf<VideoValue>('video')).toEqual({ current: 'v2', videos: library.videos });
    expect(result.current.settingsOf<StaticValue>('static')).toEqual({ current: 'p1', pictures: library.pictures });
    expect(result.current.settingsOf('day-night')).toEqual({ scene: 'astrolabe' });

    const onPicture = upgradeBackground({ ...library, current: 'p2' });
    expect(onPicture.engine).toBe('static');
    expect(onPicture.settings.static).toEqual({ version: 1, value: { current: 'p2', pictures: library.pictures } });
    expect(onPicture.settings.video).toEqual({ version: 1, value: { current: 'v1', videos: library.videos } });

    const onScene = upgradeBackground({ current: 'garden', pictures: [], videos: [] });
    expect(onScene).toEqual({ engine: 'day-night', settings: { 'day-night': { version: 1, value: { scene: 'garden' } } } });
  });

  it('upgrades a version 1 choice through the library', () => {
    expect(upgradeBackground({ kind: 'scene', id: 'tigris' }).settings['day-night']).toEqual({ version: 1, value: { scene: 'tigris' } });
    const picture = upgradeBackground({ kind: 'picture', dark: { file: 'f' } });
    expect(picture.engine).toBe('static');
    expect(picture.settings.static).toMatchObject({ value: { pictures: [{ dark: { file: 'f' } }] } });
    expect(upgradeBackground({ kind: 'video', file: 'x' }).engine).toBe('video');
    expect(upgradeBackground({ kind: 'nope' }).engine).toBe('day-night');
  });

  it('switching engines keeps each engine its own settings', () => {
    const store = newStore();
    const { result } = renderHook(() => useBackground({ store }));
    act(() => {
      result.current.setSettings('day-night', { scene: 'garden' });
    });
    act(() => {
      result.current.setSettings('static', { current: 'p', pictures: [{ id: 'p', light: { url: 'https://example.com/a.jpg' } }] });
    });
    act(() => {
      result.current.setEngine('static');
    });
    act(() => {
      result.current.setEngine('video');
    });
    act(() => {
      result.current.setEngine('day-night');
    });
    expect(result.current.engineId).toBe('day-night');
    expect(result.current.settingsOf('day-night')).toEqual({ scene: 'garden' });
    expect(result.current.settingsOf<StaticValue>('static').pictures).toHaveLength(1);
    expect(stored(store)?.settings.static).toMatchObject({ version: 1 });
  });

  it('refuses an engine that does not exist, and reads a missing engine as the default one', () => {
    const store = newStore();
    const { result } = renderHook(() => useBackground({ store }));
    let ok = true;
    act(() => {
      ok = result.current.setEngine('nope');
    });
    expect(ok).toBe(false);
    store.write(BACKGROUND_STORE_KEY, { engine: 'gone', settings: {} }, BACKGROUND_STORE_VERSION);
    expect(renderHook(() => useBackground({ store })).result.current.engineId).toBe('day-night');
  });

  it("brings an engine's older settings up with its upgrade, and uses its defaults for a newer or unreadable one", () => {
    const counter = defineBackgroundEngine<{ n: number }>({
      id: 'counter',
      order: 99,
      nameKey: 'name',
      descriptionKey: 'description',
      Settings: () => null,
      Render: () => null,
      Preview: () => null,
      usesColourMode: false,
      version: 3,
      defaults: { n: 0 },
      upgrade: (old, from) => ({ n: (old as { n: number }).n + from }),
    });
    expect(engineSettings(counter, { version: 3, value: { n: 7 } })).toEqual({ n: 7 });
    expect(engineSettings(counter, { version: 2, value: { n: 7 } })).toEqual({ n: 9 });
    expect(engineSettings(counter, { version: 4, value: { n: 7 } })).toEqual({ n: 0 });
    expect(engineSettings(counter, 'junk')).toEqual({ n: 0 });
  });
});

/** Draws an engine's Settings bound to a store, as the dialog does. */
async function renderSettings<V>(store: Store, id: string, Settings: ComponentType<BackgroundSettingsProps<V>>) {
  function Bound() {
    const { settingsOf, setSettings } = useBackground({ store });
    return <Settings value={settingsOf<V>(id)} onChange={(next) => setSettings(id, next)} t={engineWords(id, 'en')} language="en" />;
  }
  render(
    <TooltipProvider>
      <Suspense fallback={<div data-testid="settings-loading" />}>
        <Bound />
      </Suspense>
    </TooltipProvider>,
  );
  // Settings load when the dialog opens, so they arrive after the first render.
  await waitFor(() => expect(screen.queryByTestId('settings-loading')).toBeNull(), { timeout: 5000 });
}

const slotFile = (slot: string) => screen.getByTestId(`picture-${slot}`).querySelector('input[type="file"]') as HTMLInputElement;

describe('the static engine', () => {
  const draw = (value: StaticValue, isDark: boolean) =>
    render(<staticEngine.Render value={value} isDark={isDark} reducedMotion={false} />).container;
  const both: StaticValue = {
    pictures: [{ id: 'p', light: { url: 'https://example.com/day.jpg' }, dark: { url: 'https://example.com/night.jpg' } }],
  };

  it('draws the light picture in light mode and the dark one in dark mode, fixed behind the page', () => {
    const light = draw(both, false);
    expect(light.querySelector('img')).toHaveAttribute('src', 'https://example.com/day.jpg');
    expect(light.querySelector('[aria-hidden]')).toHaveClass('fixed', 'inset-0');
    cleanup();
    expect(draw(both, true).querySelector('img')).toHaveAttribute('src', 'https://example.com/night.jpg');
  });

  it('uses the one picture for both modes, and draws nothing with no picture', () => {
    const one: StaticValue = { pictures: [{ id: 'p', dark: { url: 'https://example.com/night.jpg' } }] };
    expect(draw(one, false).querySelector('img')).toHaveAttribute('src', 'https://example.com/night.jpg');
    cleanup();
    expect(draw({ pictures: [] }, false).firstChild).toBeNull();
  });

  it('Settings: the add form has Light and Dark slots; an address kept on Enter is added and shown', async () => {
    const store = newStore();
    await renderSettings(store, 'static', staticEngine.Settings);
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    const input = within(screen.getByTestId('picture-dark')).getByPlaceholderText('https://');
    fireEvent.change(input, { target: { value: 'https://example.com/night.jpg' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const value = saved(store, 'static') as StaticValue;
    expect(value.pictures).toEqual([{ id: expect.any(String), dark: { url: 'https://example.com/night.jpg' } }]);
    expect(value.current).toBe(value.pictures[0]?.id);
    expect(screen.getByTestId(`picture-${value.current}`)).toHaveAttribute('aria-pressed', 'true');
  });

  it('Settings: an address typed and Add pressed at once, with no Enter or blur, is added on the first click', async () => {
    const store = newStore();
    await renderSettings(store, 'static', staticEngine.Settings);
    const input = within(screen.getByTestId('picture-light')).getByPlaceholderText('https://');
    fireEvent.change(input, { target: { value: '  https://example.com/day.jpg ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect((saved(store, 'static') as StaticValue).pictures).toEqual([
      { id: expect.any(String), light: { url: 'https://example.com/day.jpg' } },
    ]);
  });

  it('Settings: text that is not a web address shows an error and cannot be added', async () => {
    const store = newStore();
    await renderSettings(store, 'static', staticEngine.Settings);
    const input = within(screen.getByTestId('picture-light')).getByPlaceholderText('https://');
    fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
    fireEvent.blur(input);
    expect(screen.getByText('Enter a web address that starts with http:// or https://')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    expect(stored(store)).toBeUndefined();
  });

  it('Settings: a light and a dark file are kept in the file area; Remove deletes them', async () => {
    const store = newStore();
    await renderSettings(store, 'static', staticEngine.Settings);
    fireEvent.change(slotFile('light'), { target: { files: [fileOf('x', 'day.png', 'image/png')] } });
    fireEvent.change(slotFile('dark'), { target: { files: [fileOf('y', 'night.png', 'image/png')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(saved(store, 'static')).toBeDefined());
    const picture = (saved(store, 'static') as StaticValue).pictures[0];
    const files = [picture?.light, picture?.dark].map((slot) => (slot as { file: string }).file);
    for (const id of files) expect(await getFileUrl(id)).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(saved(store, 'static')).toEqual({ pictures: [] });
    for (const id of files) await waitFor(async () => expect(await getFileUrl(id)).toBeUndefined());
  });

  it('Settings: a file whose save fails is not left in the file area', async () => {
    const store = newStore();
    vi.spyOn(store, 'write').mockReturnValue(false);
    vi.mocked(putFile).mockClear();
    await renderSettings(store, 'static', staticEngine.Settings);
    fireEvent.change(slotFile('light'), { target: { files: [fileOf('x', 'day.png', 'image/png')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('This file could not be kept on the device.')).toBeInTheDocument();
    const id = (await vi.mocked(putFile).mock.results[0]?.value) as string;
    await waitFor(async () => expect(await getFileUrl(id)).toBeUndefined());
  });

  it('Settings: Remove keeps a file that another picture still points at', async () => {
    const store = newStore();
    const id = await putFile(blobOf('x', 'image/png'));
    writeState(store, 'static', {
      static: {
        current: 'a',
        pictures: [
          { id: 'a', light: { file: id } },
          { id: 'b', light: { file: id } },
        ],
      },
    });
    await renderSettings(store, 'static', staticEngine.Settings);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect((saved(store, 'static') as StaticValue).pictures.map((item) => item.id)).toEqual(['b']);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await getFileUrl(id)).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(async () => expect(await getFileUrl(id)).toBeUndefined());
  });
});

describe('the video engine', () => {
  const drawVideo = async (value: VideoValue, reducedMotion: boolean) => {
    const { container } = render(<videoEngine.Render value={value} isDark={false} reducedMotion={reducedMotion} />);
    return waitFor(() => {
      const el = container.querySelector('video');
      expect(el).not.toBeNull();
      return el as HTMLVideoElement;
    });
  };

  it('draws the shown video muted, looping and inline, playing unless motion is reduced', async () => {
    const file = await putFile(blobOf('v', 'video/mp4'));
    const value: VideoValue = { current: 'v', videos: [{ id: 'v', file }] };
    const playing = await drawVideo(value, false);
    expect(playing.muted).toBe(true);
    expect(playing.loop).toBe(true);
    expect(playing.autoplay).toBe(true);
    expect(playing).toHaveAttribute('playsinline');
    expect(playing.closest('[aria-hidden]')).toHaveClass('fixed', 'inset-0');
    cleanup();
    expect((await drawVideo(value, true)).autoplay).toBe(false);
  });

  it('Settings: a link to motionbgs.com, an mp4 picker; a picked file is kept and shown; Remove deletes it', async () => {
    const store = newStore();
    await renderSettings(store, 'video', videoEngine.Settings);
    const link = screen.getByRole('link', { name: /motionbgs\.com/ });
    expect(link).toHaveAttribute('href', 'https://motionbgs.com/');
    expect(link).toHaveAttribute('target', '_blank');
    const input = document.querySelector('input[type="file"][accept="video/mp4"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [fileOf('v', 'clip.mp4', 'video/mp4')] } });
    await waitFor(() => expect(saved(store, 'video')).toBeDefined());
    const video = (saved(store, 'video') as VideoValue).videos[0] as { id: string; file: string };
    expect((saved(store, 'video') as VideoValue).current).toBe(video.id);
    expect(await screen.findByTestId(`video-${video.id}`)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(saved(store, 'video')).toEqual({ videos: [] });
    await waitFor(async () => expect(await getFileUrl(video.file)).toBeUndefined());
  });
});

describe('the day-night engine', () => {
  it('draws the scene as the sky fixed behind the page', async () => {
    const { container } = render(
      <MotionProvider motion="on">
        <dayNight.Render value={{ scene: 'garden' }} isDark={false} reducedMotion={false} />
      </MotionProvider>,
    );
    await waitFor(() => expect(container.querySelector('[data-sky-part]')).not.toBeNull());
    expect(container.querySelector('[aria-hidden]')).toHaveClass('fixed', 'inset-0');
  });

  it('Settings: the three scenes, the time-of-day slider and the credit; a click picks a scene', async () => {
    const store = newStore();
    await renderSettings<DayNightValue>(store, 'day-night', dayNight.Settings);
    expect(screen.getByTestId('scene-astrolabe')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('slider')).toHaveLength(1);
    expect(screen.getByText(/Scene by fnx\.tools/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('scene-tigris'));
    expect(saved(store, 'day-night')).toEqual({ scene: 'tigris' });
    expect(screen.getByTestId('scene-tigris')).toHaveAttribute('aria-pressed', 'true');
  });
});

function renderDialog(store: Store, language: 'en' | 'ar' = 'en') {
  const onOpenChange = vi.fn();
  render(
    <TooltipProvider>
      <BackgroundDialog open onOpenChange={onOpenChange} language={language} store={store} />
    </TooltipProvider>,
  );
  return onOpenChange;
}

const panel = () => screen.getByTestId('engine-preview');

describe('BackgroundDialog', () => {
  it('lists every engine with its name, marks the one in use, and shows it', async () => {
    renderDialog(newStore());
    for (const engine of BACKGROUND_ENGINES) expect(screen.getByTestId(`engine-${engine.id}`)).toBeInTheDocument();
    expect(within(screen.getByTestId('engine-day-night')).getByText('Day and night')).toBeInTheDocument();
    expect(within(screen.getByTestId('engine-day-night')).getByText('In use')).toBeInTheDocument();
    expect(within(screen.getByTestId('engine-static')).queryByText('In use')).toBeNull();
    expect(screen.getByTestId('engine-day-night')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByRole('button', { name: 'Use this' })).toBeDisabled();
    expect(await within(panel()).findByTestId('scene-astrolabe', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it("clicking an engine shows its settings and a light and dark preview when it has both; Use this switches to it and keeps the others' settings", async () => {
    const store = newStore();
    writeState(store, 'day-night', {
      'day-night': { scene: 'garden' },
      static: { current: 'p', pictures: [{ id: 'p', light: { url: 'https://example.com/a.jpg' } }] },
    });
    renderDialog(store);
    fireEvent.click(screen.getByTestId('engine-static'));
    expect(await within(panel()).findByText('Add a picture', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(within(panel()).getByText('Light')).toBeInTheDocument();
    expect(within(panel()).getByText('Dark')).toBeInTheDocument();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Use this' }));
    expect(stored(store)?.engine).toBe('static');
    expect(saved(store, 'day-night')).toEqual({ scene: 'garden' });
    expect(within(screen.getByTestId('engine-static')).getByText('In use')).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: 'Use this' })).toBeDisabled();
  });

  it('"Use as background" on a listed video makes video the page background', async () => {
    const store = newStore();
    renderDialog(store);
    fireEvent.click(screen.getByTestId('engine-video'));
    const [item] = LISTED_VIDEOS;
    fireEvent.click(await within(panel()).findByTestId(`listed-${item?.id}`, {}, { timeout: 5000 }));
    fireEvent.click(within(screen.getByTestId('listed-preview')).getByRole('button', { name: 'Use as background' }));
    expect(stored(store)?.engine).toBe('video');
    expect((saved(store, 'video') as { current?: string }).current).toBe(item?.id);
  });

  it('reopens on the engine in use, not the one last clicked', () => {
    const store = newStore();
    function Host() {
      const [open, setOpen] = useState(true);
      return (
        <TooltipProvider>
          <button type="button" onClick={() => setOpen(true)}>
            reopen
          </button>
          <BackgroundDialog open={open} onOpenChange={setOpen} language="en" store={store} />
        </TooltipProvider>
      );
    }
    render(<Host />);
    fireEvent.click(screen.getByTestId('engine-static'));
    expect(screen.getByTestId('engine-static')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'reopen' }));
    expect(screen.getByTestId('engine-day-night')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('engine-static')).toHaveAttribute('aria-pressed', 'false');
  });

  it('Done closes it', () => {
    const onOpenChange = renderDialog(newStore());
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('speaks Arabic', () => {
    renderDialog(newStore(), 'ar');
    expect(within(screen.getByTestId('engine-day-night')).getByText('الليل والنهار')).toBeInTheDocument();
    expect(within(screen.getByTestId('engine-day-night')).getByText('قيد الاستخدام')).toBeInTheDocument();
  });
});

describe('BackgroundSection', () => {
  it('shows the engine in use and opens the dialog from Change background', () => {
    render(
      <TooltipProvider>
        <BackgroundSection language="en" store={newStore()} />
      </TooltipProvider>,
    );
    expect(screen.getByText('Day and night')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Change background' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('PageBackground', () => {
  it("draws the engine in use with its settings and the page's mode", () => {
    const store = newStore();
    writeState(store, 'static', {
      static: { pictures: [{ id: 'p', light: { url: 'https://example.com/day.jpg' }, dark: { url: 'https://example.com/night.jpg' } }] },
    });
    store.write('look.mode', { mode: 'manual', manual: 'dark', darkAt: '18:00', lightAt: '06:00' }, 2);
    const { container } = render(<PageBackground store={store} />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/night.jpg');
  });

  it('draws the day-night sky by default', () => {
    const { container } = render(<PageBackground store={newStore()} />);
    expect(container.querySelector('[data-sky-part]')).not.toBeNull();
  });
});
