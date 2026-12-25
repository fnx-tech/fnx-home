import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StartPage } from '../../features/visitor/StartPage';
import ar from '../../words/ar.json';
import en from '../../words/en.json';
import { languageCatalog } from '../language/words';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { applyPageHead } from './applyPageHead';
import { addressOf, titleWithSite } from './headText';

const TAGS = `
  <meta name="description" content="old" />
  <link rel="canonical" href="https://fnx.tools/" />
  <meta property="og:title" content="old" />
  <meta property="og:description" content="old" />
  <meta property="og:url" content="https://fnx.tools/" />`;

const content = (selector: string, attribute = 'content') => document.head.querySelector(selector)?.getAttribute(attribute);

beforeEach(() => {
  document.head.insertAdjacentHTML('beforeend', TAGS);
});
afterEach(() => {
  cleanup();
  for (const node of document.head.querySelectorAll('meta[name="description"], meta[property^="og:"], link[rel="canonical"]'))
    node.remove();
});

describe('the page head', () => {
  it('writes title, description, canonical and the og tags of the page', () => {
    applyPageHead({ path: '/about', title: 'About | fnx.tools', description: 'What it is.' });
    expect(document.title).toBe('About | fnx.tools');
    expect(content('meta[name="description"]')).toBe('What it is.');
    expect(content('meta[property="og:title"]')).toBe('About | fnx.tools');
    expect(content('meta[property="og:description"]')).toBe('What it is.');
    expect(content('meta[property="og:url"]')).toBe('https://fnx.tools/about');
    expect(content('link[rel="canonical"]', 'href')).toBe('https://fnx.tools/about');
  });

  it('gives the start page its trailing slash and puts the site name after a title that lacks it', () => {
    expect(addressOf('/')).toBe('https://fnx.tools/');
    expect(titleWithSite('Install the extension', 'fnx.tools')).toBe('Install the extension | fnx.tools');
    expect(titleWithSite('About fnx.tools', 'fnx.tools')).toBe('About fnx.tools');
  });

  it('follows the language on the start page: English, then Arabic', async () => {
    const english = createDeviceStore(createMemoryBackend());
    render(<StartPage store={english} preferred={['en']} search="?home=1" />);
    expect(document.title).toBe(en['site.title']);
    expect(content('meta[name="description"]')).toBe(en['site.description']);
    cleanup();

    const arabic = createDeviceStore(createMemoryBackend());
    arabic.write('language', 'ar', 1);
    await languageCatalog.load('ar');
    render(<StartPage store={arabic} preferred={['ar']} search="?home=1" />);
    expect(document.title).toBe(ar['site.title']);
    expect(content('meta[name="description"]')).toBe(ar['site.description']);
    expect(content('meta[property="og:title"]')).toBe(ar['site.title']);
  });
});
