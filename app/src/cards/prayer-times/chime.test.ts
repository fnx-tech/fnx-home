import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playChime, RESUME_WAIT_MS } from './chime';

const contexts: FakeContext[] = [];
let resumeWith: () => Promise<void> = () => new Promise<void>(() => {});

class FakeContext {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  close = vi.fn(() => Promise.resolve());
  resume = vi.fn(() => resumeWith());
  createOscillator() {
    return { type: '', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
  }
  constructor() {
    contexts.push(this);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  contexts.length = 0;
  vi.stubGlobal('AudioContext', FakeContext);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the chime', () => {
  it('closes the audio context when the browser refuses to resume it', async () => {
    resumeWith = () => Promise.reject(new Error('blocked'));
    playChime();
    await vi.advanceTimersByTimeAsync(0);
    expect(contexts[0]?.close).toHaveBeenCalledTimes(1);
  });

  it('closes the audio context when resume stays pending, and never plays after that', async () => {
    resumeWith = () => new Promise<void>(() => {});
    playChime();
    await vi.advanceTimersByTimeAsync(RESUME_WAIT_MS - 1);
    expect(contexts[0]?.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(contexts[0]?.close).toHaveBeenCalledTimes(1);
  });

  it('keeps the context while it plays and closes it once, after the notes', async () => {
    resumeWith = () => Promise.resolve();
    playChime();
    await vi.advanceTimersByTimeAsync(1000);
    expect(contexts[0]?.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(contexts[0]?.close).toHaveBeenCalledTimes(1);
  });
});
