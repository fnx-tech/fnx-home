import { TooltipProvider } from '@fenix/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AddAgainDialog } from './AddAgainDialog';

afterEach(cleanup);

describe('Add it again, from the page', () => {
  it('opens Add from file for the one widget', async () => {
    render(
      <TooltipProvider>
        <AddAgainDialog
          copyId="store-widget-2"
          expectedId="my-widget"
          settings={{ storedOptions: () => undefined, setOptions: vi.fn() }}
          language="en"
          onClose={vi.fn()}
        />
      </TooltipProvider>,
    );
    expect(await screen.findByRole('dialog', { name: 'Add from file' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
  });
});
