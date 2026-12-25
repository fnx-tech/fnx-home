import { cleanup, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useModalFocus } from './useModalFocus';

function Window({ onEscape }: { onEscape: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus(ref, onEscape);
  return (
    <div ref={ref} tabIndex={-1}>
      <button type="button">inside</button>
    </div>
  );
}

afterEach(cleanup);

describe('useModalFocus', () => {
  it('calls the newest Escape callback, not the one it first got', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Window onEscape={first} />);
    rerender(<Window onEscape={second} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
