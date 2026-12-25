import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDeviceStore } from './createDeviceStore';
import { createMemoryBackend } from './createMemoryBackend';
import { useStoredValue } from './useStoredValue';

function Probe({ store }: { store: ReturnType<typeof createDeviceStore> }) {
  const { value, setValue, removeValue } = useStoredValue<number>('count', { version: 1, store });
  return (
    <div>
      <output>{value === undefined ? 'empty' : value}</output>
      <button type="button" onClick={() => setValue((current) => (current ?? 0) + 1)}>
        add
      </button>
      <button type="button" onClick={removeValue}>
        clear
      </button>
    </div>
  );
}

describe('useStoredValue', () => {
  afterEach(cleanup);

  it('shows nothing stored, then updates on set and remove', () => {
    const store = createDeviceStore(createMemoryBackend());
    render(<Probe store={store} />);
    expect(screen.getByRole('status')).toHaveTextContent('empty');
    fireEvent.click(screen.getByRole('button', { name: 'add' }));
    fireEvent.click(screen.getByRole('button', { name: 'add' }));
    expect(screen.getByRole('status')).toHaveTextContent('2');
    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(screen.getByRole('status')).toHaveTextContent('empty');
  });

  it('shows a value already stored', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write('count', 9, 1);
    render(<Probe store={store} />);
    expect(screen.getByRole('status')).toHaveTextContent('9');
  });

  it('updates when another tab changes the value', () => {
    const backend = createMemoryBackend();
    render(<Probe store={createDeviceStore(backend)} />);
    act(() => backend.changeExternally('count', JSON.stringify({ v: 1, t: 1, d: 5 })));
    expect(screen.getByRole('status')).toHaveTextContent('5');
  });
});
