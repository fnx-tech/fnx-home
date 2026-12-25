import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardBoundary } from './CardBoundary';

function Probe({ broken }: { broken: boolean }) {
  if (broken) throw new Error('bad option');
  return <p>drawn</p>;
}

const boundary = (broken: boolean, resetKey: string) => (
  <CardBoundary message="Failed" retryLabel="Retry" resetKey={resetKey}>
    <Probe broken={broken} />
  </CardBoundary>
);

describe('CardBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('draws the card again when its options, language or surface change after a failure', () => {
    const view = render(boundary(true, '[{"a":1},"en","default"]'));
    expect(screen.getByText('Failed')).toBeInTheDocument();
    view.rerender(boundary(false, '[{"a":2},"en","default"]'));
    expect(screen.getByText('drawn')).toBeInTheDocument();
  });

  it('keeps the failure while nothing the card draws from changes', () => {
    const view = render(boundary(true, 'same'));
    view.rerender(boundary(false, 'same'));
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });
});
