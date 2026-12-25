import { FenixAppProvider } from '@fenix/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKGROUND_STORE_KEY, BACKGROUND_STORE_VERSION } from '../../looks/background';
import type { Language } from '../../platform/language/languages';
import { deviceStore } from '../../platform/store/appDeviceStore';
import { COMPANY_URL, type FooterKey, FooterStrip } from './FooterStrip';

const WORDS: Record<Language, Record<FooterKey, string>> = {
  en: { 'footer.tagline': 'We care, so you can create', 'footer.videocredit': 'Background video:' },
  ar: { 'footer.tagline': 'نهتم، لتُبدع أنت', 'footer.videocredit': 'فيديو الخلفية:' },
};
const URL = COMPANY_URL;

function strip(language: Language, companyUrl?: string) {
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <FooterStrip t={(key) => WORDS[language]?.[key] ?? key} language={language} companyUrl={companyUrl} />
    </FenixAppProvider>,
  );
}

const background = (engine: string, value: unknown) =>
  deviceStore.write(BACKGROUND_STORE_KEY, { engine, settings: { [engine]: { version: 1, value } } }, BACKGROUND_STORE_VERSION);

afterEach(() => {
  cleanup();
  deviceStore.write(BACKGROUND_STORE_KEY, { engine: 'day-night', settings: {} }, BACKGROUND_STORE_VERSION);
});

describe('FooterStrip', () => {
  it('wears the same plate as the header', () => {
    strip('en', URL);
    expect(screen.getByRole('contentinfo')).toHaveClass('bg-cards-surface', 'backdrop-cards', 'rounded-cards-lg');
  });

  it('English with the link: the credit links to the company and the line shows', () => {
    strip('en', URL);
    const link = screen.getByRole('link', { name: 'Fenix Technology' });
    expect(link.getAttribute('href')).toBe('https://fnx.codes');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(screen.getByText(/© 2026/)).toBeTruthy();
    expect(screen.getByText('We care, so you can create')).toBeTruthy();
    expect(screen.queryByText(/Developed By/)).toBeNull();
  });

  it('English without the link: the credit text stays, no link is drawn', () => {
    strip('en');
    expect(screen.queryByRole('link', { name: 'Fenix Technology' })).toBeNull();
    expect(screen.getByText('Fenix Technology')).toBeTruthy();
    expect(screen.getByText('We care, so you can create')).toBeTruthy();
  });

  it('Arabic with the link', () => {
    strip('ar', URL);
    const link = screen.getByRole('link', { name: 'تقنية العنقاء' });
    expect(link.getAttribute('href')).toBe(URL);
    expect(screen.getByText('نهتم، لتُبدع أنت')).toBeTruthy();
  });

  it('Arabic without the link', () => {
    strip('ar');
    expect(screen.queryByRole('link', { name: 'تقنية العنقاء' })).toBeNull();
    expect(screen.getByText('تقنية العنقاء')).toBeTruthy();
    expect(screen.getByText('نهتم، لتُبدع أنت')).toBeTruthy();
  });

  it('credits motionbgs.com, linked to the video page, while a listed video is the background', () => {
    background('video', { current: 'motionbgs:rainy-forest', videos: [] });
    strip('en', URL);
    expect(screen.getByText(/Background video:/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'motionbgs.com' });
    expect(link.getAttribute('href')).toBe('https://motionbgs.com/rainy-forest');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('shows no credit for the visitor’s own video or another background', () => {
    background('video', { current: 'own-1', videos: [{ id: 'own-1', file: 'f' }] });
    strip('en', URL);
    expect(screen.queryByText(/Background video:/)).toBeNull();
    cleanup();
    background('day-night', { scene: 'astrolabe' });
    strip('ar', URL);
    expect(screen.queryByText(/فيديو الخلفية/)).toBeNull();
  });

  it('links to the About page in both languages, with or without the company link', () => {
    strip('en');
    expect(screen.getByRole('link', { name: 'About fnx.tools' })).toHaveAttribute('href', '/about');
    cleanup();
    strip('ar', URL);
    expect(screen.getByRole('link', { name: 'حول fnx.tools' })).toHaveAttribute('href', '/about');
  });
});
