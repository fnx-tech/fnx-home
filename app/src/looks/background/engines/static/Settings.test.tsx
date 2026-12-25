import { TooltipProvider } from '@fenix/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { engineWords } from '../../backgroundEngines';
import { StaticSettings } from './Settings';
import type { StaticValue } from './staticValue';

afterEach(cleanup);

function settings(value: StaticValue) {
  render(
    <TooltipProvider>
      <StaticSettings value={value} onChange={vi.fn(() => true)} t={engineWords('static', 'en')} language="en" />
    </TooltipProvider>,
  );
}

describe('the static engine settings', () => {
  it('says no picture is added yet when there is none, and not once one is', () => {
    settings({ pictures: [] });
    expect(screen.getByTestId('nothing-added')).toHaveTextContent('default sky');
    cleanup();
    settings({ current: 'p', pictures: [{ id: 'p', light: { url: 'https://example.com/a.jpg' } }] });
    expect(screen.queryByTestId('nothing-added')).toBeNull();
  });
});
