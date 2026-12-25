import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFitCount } from './useFitCount';

function Parts({ sizes, axis = 'height', gap = 0, part }: { sizes: number[]; axis?: 'width' | 'height'; gap?: number; part?: string }) {
  const fit = useFitCount(sizes.length, axis, gap, part);
  return (
    <div ref={fit.ref} data-testid="box">
      {sizes.map((size, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list in a test
        <div key={index} hidden={index >= fit.count} data-size={size}>
          <span data-part="inner" data-size={size}>
            part {index}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Lays the box out: `room` px along the axis, each part (or its inner element) as big as its `data-size`. */
function layout(room: number, axis: 'width' | 'height') {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, axis === 'height' ? 'clientHeight' : 'clientWidth', 'get').mockReturnValue(room);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const size = Number(this.dataset.size ?? 0);
    return { width: axis === 'width' ? size : 0, height: axis === 'height' ? size : 0 } as DOMRect;
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const hiddenParts = () => screen.getAllByText(/part \d/).filter((node) => node.closest('[hidden]'));

describe('useFitCount', () => {
  it('keeps every part where there is no layout', () => {
    render(<Parts sizes={[30, 30, 30]} />);
    expect(hiddenParts()).toHaveLength(0);
  });

  it('keeps the parts that fit whole, in order, and hides the rest', () => {
    layout(70, 'height');
    render(<Parts sizes={[30, 30, 30, 30]} />);
    expect(hiddenParts().map((node) => node.textContent)).toEqual(['part 2', 'part 3']);
  });

  it('counts the least gap between parts', () => {
    layout(70, 'width');
    render(<Parts sizes={[30, 30, 30]} axis="width" gap={10} />);
    expect(hiddenParts().map((node) => node.textContent)).toEqual(['part 2']);
  });

  it('measures the element inside each part when a selector is given', () => {
    layout(100, 'width');
    render(<Parts sizes={[40, 40, 40]} axis="width" gap={8} part='[data-part="inner"]' />);
    expect(hiddenParts().map((node) => node.textContent)).toEqual(['part 2']);
  });
});
