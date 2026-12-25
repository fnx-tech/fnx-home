import { TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { card } from './card';
import { DEFAULT_OPTIONS, type StoreWidgetOptions } from './options';
import en from './words/en.json';

vi.mock('./useKeptCode', () => ({ useKeptCode: () => ({ state: 'missing' }) }));

const t = (key: string) => (en as Record<string, string>)[key] ?? key;
const OPTIONS: StoreWidgetOptions = {
  ...DEFAULT_OPTIONS,
  id: 'my-widget',
  from: 'file',
  version: '1.0.0',
  fileId: 'gone',
  info: { name: { en: 'My widget', ar: 'أداتي' }, author: 'Me', sizes: [{ w: 2, h: 2 }], outside: [] },
};

afterEach(cleanup);

const draw = (addFromFile?: (expectedId: string) => void) =>
  render(
    <TooltipProvider>
      {card.render({ w: 3, h: 2, size: undefined, t, language: 'en', options: OPTIONS, id: 'store-widget-2', addFromFile })}
    </TooltipProvider>,
  );

describe('a private widget whose file is gone', () => {
  it('says so and the button asks the page to open Add from file for this widget', async () => {
    const addFromFile = vi.fn();
    draw(addFromFile);
    expect(await screen.findByText("The widget's file is not on this device")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add it again' }));
    expect(addFromFile).toHaveBeenCalledWith('my-widget');
  });

  it('shows no button where the page cannot open the screen', async () => {
    draw();
    await screen.findByText("The widget's file is not on this device");
    expect(screen.queryByRole('button', { name: 'Add it again' })).toBeNull();
  });
});
