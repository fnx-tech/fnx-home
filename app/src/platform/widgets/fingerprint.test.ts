import { Blob as NodeBlob } from 'node:buffer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { type FileArea, fetchAndKeep, readKeptFile } from './fileKeeper';
import { matchesFingerprint, sha256Hex } from './fingerprint';

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

function memoryFiles(): FileArea & { all: Map<string, Blob> } {
  const all = new Map<string, Blob>();
  let next = 0;
  return {
    all,
    put: async (blob) => {
      next += 1;
      all.set(`f${next}`, blob);
      return `f${next}`;
    },
    get: async (id) => all.get(id),
    remove: async (id) => void all.delete(id),
  };
}

describe('fingerprints', () => {
  it('computes the sha256 of the bytes as 64 lowercase hex characters', async () => {
    expect(await sha256Hex(bytesOf('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('refuses a file whose fingerprint differs and keeps the old version', async () => {
    const store = createDeviceStore(createMemoryBackend());
    const files = memoryFiles();
    const good = bytesOf('old widget');
    const kept = await fetchAndKeep(
      { id: 'a', version: '1.0.0', file: 'a/1.0.0.js', sha256: await sha256Hex(good) },
      { store, files, fetcher: async () => new Response(good) },
    );
    expect(kept.ok).toBe(true);

    const tampered = await fetchAndKeep(
      { id: 'a', version: '1.1.0', file: 'a/1.1.0.js', sha256: await sha256Hex(bytesOf('what the store listed')) },
      { store, files, fetcher: async () => new Response(bytesOf('something else')) },
    );
    expect(tampered).toEqual({ ok: false, reason: 'fingerprint' });
    expect(files.all.size).toBe(1);
    expect(await readKeptFile('a', '1.0.0', { store, files })).toBeDefined();
    expect(await readKeptFile('a', '1.1.0', { store, files })).toBeUndefined();
    expect(await matchesFingerprint(good, 'f'.repeat(64))).toBe(false);
  });
});
