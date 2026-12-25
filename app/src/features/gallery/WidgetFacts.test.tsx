import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WidgetFacts } from './WidgetFacts';
import { galleryWords } from './words';

afterEach(cleanup);

const info = {
  name: { en: 'W', ar: 'و' },
  author: 'Me',
  version: '1.0.0',
  sizes: [
    { w: 2, h: 2 },
    { w: 4, h: 3 },
  ],
  outside: [
    { address: 'https://api.example.com', reason: { en: 'Reads data', ar: 'يقرأ بيانات' }, when: 'On open' },
    { address: 'https://api.example.com', reason: { en: 'Sends a ping', ar: 'يرسل نبضة' }, when: 'Daily' },
  ],
};

describe('what a widget declares', () => {
  it('keeps the size list in one left-to-right run, also in an Arabic page', () => {
    render(<WidgetFacts info={info} language="ar" w={galleryWords('ar')} />);
    const list = screen.getByText('2×2, 4×3');
    expect(list.tagName).toBe('BDI');
    expect(list.getAttribute('dir')).toBe('ltr');
  });

  it('isolates the Latin parts of an Arabic label and keeps the colon after it', () => {
    render(<WidgetFacts info={info} language="ar" owner="fnx-tech" w={galleryWords('ar')} />);
    expect(screen.getByText('على GitHub').tagName).toBe('BDI');
    expect(screen.getByText('الأحجام').parentElement?.textContent).toBe('الأحجام: 2×2, 4×3');
  });

  it('lists an address declared twice once for each reason, with no repeated key', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<WidgetFacts info={info} language="en" w={galleryWords('en')} />);
    expect(screen.getAllByText('https://api.example.com')).toHaveLength(2);
    expect(screen.getByText('Reads data')).toBeTruthy();
    expect(screen.getByText('Sends a ping')).toBeTruthy();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("shows each reason in the visitor's language", () => {
    render(<WidgetFacts info={info} language="ar" w={galleryWords('ar')} />);
    expect(screen.getByText('يقرأ بيانات')).toBeTruthy();
    expect(screen.queryByText('Reads data')).toBeNull();
  });

  it('shows the GitHub account on its own line, isolated left to right, and nothing for a private widget', () => {
    render(<WidgetFacts info={info} language="ar" owner="fnx-tech" w={galleryWords('ar')} />);
    const account = screen.getByText('fnx-tech');
    expect(account.tagName).toBe('BDI');
    expect(account.getAttribute('dir')).toBe('ltr');
    expect(account.parentElement?.textContent).toBe('على GitHub: fnx-tech');
    cleanup();
    render(<WidgetFacts info={info} language="en" w={galleryWords('en')} />);
    expect(screen.queryByText(/On GitHub/)).toBeNull();
  });
});
