import { FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SetHomeSection } from './SetHomeSection';
import en from './words/en.json';

const shell = (children: React.ReactNode) => (
  <FenixAppProvider brand="fenix" style="soft">
    <TooltipProvider>{children}</TooltipProvider>
  </FenixAppProvider>
);
const pageLinks = () =>
  screen
    .getAllByRole('link')
    .map((link) => link.textContent)
    .filter((text) => text === en['sethome.section.home.page'] || text === en['sethome.section.extension.page']);

afterEach(cleanup);

describe('the settings section order', () => {
  it('lists the homepage first while no store link is set', () => {
    render(shell(<SetHomeSection language="en" browser="chromium" />));
    expect(pageLinks()).toEqual([en['sethome.section.home.page'], en['sethome.section.extension.page']]);
  });

  it('lists the extension first when a store link exists for the visitor browser', () => {
    render(shell(<SetHomeSection language="en" browser="chromium" links={{ chrome: 'https://store.test/chrome' }} />));
    expect(pageLinks()).toEqual([en['sethome.section.extension.page'], en['sethome.section.home.page']]);
  });
});
