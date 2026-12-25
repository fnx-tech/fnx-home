import { describe, expect, it } from 'vitest';
import { createPlayer } from './slideshowPlayer';

describe('the slideshow player', () => {
  it('follows the clock in order, wrapping round', () => {
    const player = createPlayer(3, 'sequence');
    expect([0, 1, 2, 3, 4].map((slot) => player.pick(slot))).toEqual([0, 1, 2, 0, 1]);
    expect(player.peek(5)).toBe(2);
  });

  it('shows every picture once before any repeats in random order', () => {
    const player = createPlayer(5, 'random');
    for (let round = 0; round < 20; round++) {
      const dealt = Array.from({ length: 5 }, () => player.pick(0));
      expect([...dealt].sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('never repeats a picture across two deals', () => {
    const player = createPlayer(2, 'random', () => 0);
    const picks = Array.from({ length: 40 }, () => player.pick(0));
    for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1]);
  });

  it('peeks at the picture that pick then gives', () => {
    const player = createPlayer(4, 'random');
    for (let i = 0; i < 12; i++) {
      const next = player.peek(0);
      expect(player.pick(0)).toBe(next);
    }
  });

  it('copes with one picture and none', () => {
    expect(createPlayer(1, 'random').pick(7)).toBe(0);
    expect(createPlayer(0, 'sequence').pick(7)).toBe(0);
  });
});
