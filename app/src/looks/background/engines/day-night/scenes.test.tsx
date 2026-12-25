import { MotionProvider } from '@fenix/ui';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SkyBackground } from '../../../sky/SkyBackground';
import { SkyPreview } from '../../../sky/SkyPreview';
import { SKY_IDS } from '../../../sky/skyIds';
import ar from './words/ar.json';
import en from './words/en.json';

const BAGHDAD = 'Asia/Baghdad';
/** Baghdad keeps UTC+3 all year; on 22 October the sun rises near 6.1 and sets near 17.6. */
const at = (hours: number) => new Date(Date.parse('2026-10-22T00:00:00+03:00') + hours * 3_600_000);
const NEW_SCENES = ['bauhaus', 'ukiyo', 'dunes', 'city', 'aurora'] as const;
const MOMENTS = [
  ['night', 1, 'moon'],
  ['dawn', 6.5, 'sun'],
  ['noon', 12, 'sun'],
  ['dusk', 18, 'moon'],
] as const;

const part = (container: HTMLElement, name: string) => container.querySelectorAll(`[data-sky-part="${name}"]`).length;
const animations = (container: HTMLElement) => container.querySelectorAll('animate, animateTransform').length;

/** Waits for the chosen scene's lazy chunk (FT-N2): the svg holds more than its gradient and backdrop. */
const drawn = (container: HTMLElement) => waitFor(() => expect(container.querySelector('svg > :not(defs):not(rect)')).not.toBeNull());

afterEach(cleanup);

describe('the five newer scenes', () => {
  it.each(NEW_SCENES)('%s is one of the picker’s skies', (scene) => {
    expect(SKY_IDS).toContain(scene);
  });

  it.each(NEW_SCENES.flatMap((scene) => MOMENTS.map(([moment, hours, body]) => [scene, moment, hours, body] as const)))(
    '%s draws at %s with the %s’s body in the sky',
    async (scene, _moment, hours, body) => {
      const { container } = render(<SkyPreview sky={scene} date={at(hours)} timeZone={BAGHDAD} />);
      await drawn(container);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('data-sky', scene);
      expect(part(container, body)).toBe(1);
      expect(part(container, body === 'sun' ? 'moon' : 'sun')).toBe(0);
      expect(container.innerHTML).not.toMatch(/NaN|undefined/);
    },
  );

  it.each(NEW_SCENES)('%s is a still frame when Fenix asks for less motion, and moves when it does not', async (scene) => {
    const still = render(
      <MotionProvider motion="off">
        <SkyBackground sky={scene} timeZone={BAGHDAD} />
      </MotionProvider>,
    );
    await drawn(still.container);
    expect(still.container.querySelector('svg')).toHaveAttribute('data-sky-motion', 'still');
    expect(animations(still.container)).toBe(0);
    still.unmount();
    const moving = render(
      <MotionProvider motion="on">
        <SkyBackground sky={scene} timeZone={BAGHDAD} />
      </MotionProvider>,
    );
    await drawn(moving.container);
    expect(moving.container.querySelector('svg')).toHaveAttribute('data-sky-motion', 'moving');
    expect(animations(moving.container)).toBeGreaterThan(0);
  });

  it('the city’s windows light up as the day goes', async () => {
    const lit = async (hours: number) => {
      const { container, unmount } = render(<SkyPreview sky="city" date={at(hours)} timeZone={BAGHDAD} />);
      await drawn(container);
      const d = container.querySelector('[data-sky-part="windows"]')?.getAttribute('d') ?? '';
      unmount();
      return d.split('M').length - 1;
    };
    const evening = await lit(17.8);
    expect(await lit(12)).toBe(0);
    expect(evening).toBeGreaterThan(0);
    expect(await lit(21)).toBeGreaterThan(evening);
  });
});

describe('scene names', () => {
  it.each(SKY_IDS)('%s has a name in English and Arabic', (scene) => {
    const key = `scene.${scene}`;
    expect((en as Record<string, string>)[key]).toBeTruthy();
    expect((ar as Record<string, string>)[key]).toMatch(/[\u0600-\u06FF]/);
  });
});
