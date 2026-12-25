import { Button, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { InviteButtons } from './InviteButtons';

const shell = (children: React.ReactNode) => (
  <FenixAppProvider brand="fenix" style="soft">
    <TooltipProvider>{children}</TooltipProvider>
  </FenixAppProvider>
);
const hrefs = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

afterEach(cleanup);

describe('the invitation buttons', () => {
  it('put the homepage first while no store link is set', () => {
    render(shell(<InviteButtons language="en" onSky browser="chromium" />));
    expect(hrefs()).toEqual(['/make-home', '/extension']);
  });

  it('give the main style to the homepage and the second style to the extension while no link is set', () => {
    render(shell(<InviteButtons language="en" onSky browser="chromium" />));
    const [home, extension] = screen.getAllByRole('link');
    expect(home?.getAttribute('href')).toBe('/make-home');
    expect(extension?.getAttribute('href')).toBe('/extension');
    const [homeClass, extensionClass] = [home?.className, extension?.className];
    cleanup();
    render(
      shell(
        <>
          <Button asChild variant="solid" tone="primary" size="md">
            <a href="/main">main</a>
          </Button>
          <Button asChild variant="solid" tone="secondary" size="md">
            <a href="/second">second</a>
          </Button>
        </>,
      ),
    );
    const [mainClass, secondClass] = screen.getAllByRole('link').map((link) => link.className);
    expect(mainClass).not.toBe(secondClass);
    expect(homeClass).toBe(mainClass);
    expect(extensionClass).toBe(secondClass);
  });

  it('put the extension first when a store link exists for the visitor browser', () => {
    render(shell(<InviteButtons language="en" onSky browser="chromium" links={{ chrome: 'https://store.test/chrome' }} />));
    expect(hrefs()).toEqual(['/extension', '/make-home']);
  });

  it('keep the homepage first when the only store link is for another browser', () => {
    render(shell(<InviteButtons language="en" browser="firefox" links={{ chrome: 'https://store.test/chrome' }} stacked />));
    expect(hrefs()).toEqual(['/make-home', '/extension']);
  });

  it('keep the homepage first in a browser the extension is not made for', () => {
    render(shell(<InviteButtons language="en" browser="safari" links={{ chrome: 'https://store.test/chrome' }} />));
    expect(hrefs()).toEqual(['/make-home', '/extension']);
  });
});
