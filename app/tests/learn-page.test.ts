import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildLearnPages } from '../scripts/learn-plugin';

// vitest runs from app/
const realLearn = path.resolve(process.cwd(), 'learn');
const SCRIPT = '../learn/learn.js';
const CODE = 'docker run pocketbase';

const meta = {
  title: { en: 'Sample', ar: 'مثال' },
  description: { en: 'English description of the sample page.', ar: 'وصف المثال بالعربية.' },
  ready: true,
  checked: '2026-12-18',
  outside: [],
  others: [],
};

function builtPage(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fnx-learn-'));
  try {
    fs.copyFileSync(path.join(realLearn, 'template.html'), path.join(folder, 'template.html'));
    fs.mkdirSync(path.join(folder, 'sample'));
    fs.writeFileSync(path.join(folder, 'sample', 'meta.json'), JSON.stringify(meta), 'utf8');
    const body = `<ol class="steps"><li id="run"><p>Run it</p><pre class="code"><code>${CODE}</code></pre></li></ol>`;
    fs.writeFileSync(path.join(folder, 'sample', 'en.html'), body, 'utf8');
    fs.writeFileSync(path.join(folder, 'sample', 'ar.html'), body.replace('Run it', 'شغّله'), 'utf8');
    return buildLearnPages(folder, { readyOnly: true })[0]?.html ?? '';
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const section = (language: string) =>
  (document.querySelector<HTMLElement>(`section[data-lang="${language}"]`) ??
    document
      .querySelector<HTMLTemplateElement>('template[data-lang-template]')
      ?.content.querySelector<HTMLElement>(`section[data-lang="${language}"]`)) as HTMLElement;
const inDocument = (language: string) => document.querySelector(`section[data-lang="${language}"]`) !== null;
const button = (language: string) =>
  document.querySelector<HTMLButtonElement>(`button[data-lang-button="${language}"]`) as HTMLButtonElement;

async function openPage(url = '/learn/sample/') {
  document.documentElement.innerHTML = builtPage();
  window.history.pushState({}, '', url);
  vi.resetModules();
  await import(/* @vite-ignore */ SCRIPT);
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  document.documentElement.innerHTML = '';
  vi.restoreAllMocks();
});

describe('the learn page', () => {
  it('the switch shows one language, sets its direction, remembers the choice, and obeys ?lang', async () => {
    await openPage();
    expect(inDocument('en')).toBe(true);
    expect(inDocument('ar')).toBe(false);
    expect(button('en').getAttribute('aria-pressed')).toBe('true');

    button('ar').click();
    expect(inDocument('ar')).toBe(true);
    expect(section('ar').getAttribute('dir')).toBe('rtl');
    expect(section('ar').getAttribute('lang')).toBe('ar');
    expect(inDocument('en')).toBe(false);
    expect(button('ar').getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('fnx-learn:language')).toBe('ar');

    await openPage();
    expect(inDocument('ar')).toBe(true);
    expect(inDocument('en')).toBe(false);

    localStorage.setItem('fnx-learn:language', 'ar');
    await openPage('/learn/sample/?lang=en');
    expect(inDocument('en')).toBe(true);
    expect(inDocument('ar')).toBe(false);
  });

  it('opens in Arabic for ?lang=ar and when the browser prefers Arabic', async () => {
    await openPage('/learn/sample/?lang=ar');
    expect(inDocument('ar')).toBe(true);
    expect(localStorage.getItem('fnx-learn:language')).toBeNull();

    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ar-IQ', 'en']);
    await openPage();
    expect(inDocument('ar')).toBe(true);
  });

  it('holds one language in the document and the other in a template, so every id is there once; scripts off show English', async () => {
    const html = builtPage();
    expect(html).toMatch(/<nav class="switch"[^>]*\shidden/);
    const outside = html.replace(/<template[\s\S]*?<\/template>/, '');
    expect(outside.match(/<section class="lang"/g)).toHaveLength(1);
    expect(outside).toContain('data-lang="en"');
    expect(outside.match(/<h1>/g)).toHaveLength(1);
    expect(html.match(/<template data-lang-template>[\s\S]*data-lang="ar"[\s\S]*<\/template>/)).not.toBeNull();

    await openPage('/learn/sample/?lang=ar');
    expect(document.querySelectorAll('#run')).toHaveLength(1);
    expect(document.querySelector('#run')?.textContent).toContain('شغّله');
    button('en').click();
    expect(document.querySelectorAll('#run')).toHaveLength(1);
    expect(document.querySelector('#run')?.textContent).toContain('Run it');
  });

  it('adds a Copy button to every code block that copies it and says Copied in that language', async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void written.push(text) },
    });
    await openPage('/learn/sample/?lang=ar');
    const copy = section('ar').querySelector<HTMLButtonElement>('button.copy');
    expect(copy?.textContent).toBe('نسخ');
    expect(section('en').querySelector('button.copy')?.textContent).toBe('Copy');
    copy?.click();
    await vi.waitFor(() => expect(written).toEqual([CODE]));
    await vi.waitFor(() => expect(document.getElementById('learn-status')?.textContent).toBe('تم النسخ'));
    expect(document.getElementById('learn-status')?.getAttribute('aria-live')).toBe('polite');
  });

  it('follows the dark colour scheme and opens the page when the address has a hash that cannot be decoded', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined }));
    try {
      await openPage('/learn/sample/#%E0%A4%A');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.querySelectorAll('section[data-lang]').length).toBeGreaterThan(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('clears the Copied message two seconds after the last Copy click, not the first', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => undefined } });
    const set = vi.spyOn(globalThis, 'setTimeout');
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    await openPage('/learn/sample/?lang=en');
    const copy = section('en').querySelector<HTMLButtonElement>('button.copy');
    copy?.click();
    await vi.waitFor(() => expect(document.getElementById('learn-status')?.textContent).toBe('Copied'));
    copy?.click();
    const timersNow = () => set.mock.calls.flatMap((call, index) => (call[1] === 2000 ? [set.mock.results[index]?.value] : []));
    await vi.waitFor(() => expect(timersNow()).toHaveLength(2));
    const timers = timersNow();
    expect(clear).toHaveBeenCalledWith(timers[0]);
  });
});
