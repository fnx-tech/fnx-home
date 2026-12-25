import { FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { CHOICE_KEY, USAGE_VERSION, VISITOR_KEY } from '../../platform/usage/usage';
import { UsageSettings } from './UsageSettings';
import ar from './words/ar.json';
import en from './words/en.json';

function store(seed: { choice?: string; visitor?: string } = {}) {
  const made = createDeviceStore(createMemoryBackend());
  if (seed.choice) made.write(CHOICE_KEY, seed.choice, USAGE_VERSION);
  if (seed.visitor) made.write(VISITOR_KEY, seed.visitor, USAGE_VERSION);
  return made;
}

function shell(children: React.ReactNode) {
  return (
    <FenixAppProvider brand="fenix" style="soft">
      <TooltipProvider>{children}</TooltipProvider>
    </FenixAppProvider>
  );
}

function setSignals(on: boolean) {
  Object.defineProperty(navigator, 'doNotTrack', { value: on ? '1' : null, configurable: true });
}

afterEach(() => {
  cleanup();
  setSignals(false);
});

describe('the usage settings', () => {
  it('is on when unasked and when the answer was yes', () => {
    render(shell(<UsageSettings language="en" store={store()} />));
    expect(screen.getByRole('switch', { name: en['usage.switch'] })).toBeChecked();
    cleanup();
    render(shell(<UsageSettings language="en" store={store({ choice: 'yes' })} />));
    expect(screen.getByRole('switch', { name: en['usage.switch'] })).toBeChecked();
  });

  it('keeps an earlier "no" off', () => {
    render(shell(<UsageSettings language="en" store={store({ choice: 'no' })} />));
    expect(screen.getByRole('switch', { name: en['usage.switch'] })).not.toBeChecked();
  });

  it('off writes the answer and deletes the visitor number, on keeps none until the next event', () => {
    const kept = store({ visitor: '0123456789abcdef' });
    render(shell(<UsageSettings language="en" store={kept} />));
    const toggle = screen.getByRole('switch', { name: en['usage.switch'] });
    fireEvent.click(toggle);
    expect(kept.read(CHOICE_KEY, { version: USAGE_VERSION })).toBe('no');
    expect(kept.read(VISITOR_KEY, { version: USAGE_VERSION })).toBeUndefined();
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(kept.read(CHOICE_KEY, { version: USAGE_VERSION })).toBe('yes');
    expect(kept.read(VISITOR_KEY, { version: USAGE_VERSION })).toBeUndefined();
    expect(toggle).toBeChecked();
  });

  it('is not changed by Do Not Track', () => {
    setSignals(true);
    render(shell(<UsageSettings language="en" store={store()} />));
    const toggle = screen.getByRole('switch', { name: en['usage.switch'] });
    expect(toggle).toBeEnabled();
    expect(toggle).toBeChecked();
  });

  it('says what is counted, in English and Arabic, and names no list of reports', () => {
    render(shell(<UsageSettings language="en" store={store()} />));
    fireEvent.click(screen.getByRole('button', { name: en['usage.what.title'] }));
    expect(screen.getByText(en['usage.what.body'])).toBeInTheDocument();
    cleanup();
    render(shell(<UsageSettings language="ar" store={store()} />));
    fireEvent.click(screen.getByRole('button', { name: ar['usage.what.title'] }));
    expect(screen.getByText(ar['usage.what.body'])).toBeInTheDocument();
    expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort());
    expect(Object.keys(en).some((key) => key.startsWith('usage.reports') || key.startsWith('usage.question'))).toBe(false);
  });
});
