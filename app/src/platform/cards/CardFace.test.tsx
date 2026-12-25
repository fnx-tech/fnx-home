import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardFace } from './CardFace';
import { publishBackdrop, resetBackdrop } from './useBackdrop';

function html(face: 'card' | 'none', surface: string) {
  const { container } = render(
    <CardFace face={face} surface={surface}>
      <span>x</span>
    </CardFace>,
  );
  return container.innerHTML;
}

describe('CardFace', () => {
  const plain = html('none', 'default');

  it('draws no Card and no padding for a face:none card under a colour', () => {
    const out = html('none', 'oklch(0.7 0.1 200)');
    expect(out).toBe(plain);
    expect(out).not.toMatch(/overflow-hidden|\bp-\d|\bpx-|\bpy-/);
  });

  it('draws no Card and no padding for a face:none card under transparent, and no plate', () => {
    const out = html('none', 'transparent');
    expect(out).not.toContain('data-backdrop-plate');
    expect(out).not.toMatch(/overflow-hidden|\bp-\d|\bpx-|\bpy-/);
  });

  it('keeps the tone fit under transparent when the backdrop asks for one', () => {
    act(() => publishBackdrop({ tone: undefined, pageDark: false }));
    const out = html('none', 'transparent');
    resetBackdrop();
    expect(out).toContain('data-backdrop-fit="halo"');
    expect(out).not.toContain('data-backdrop-plate');
  });

  it('draws the plate under Default for a textOnPage card', () => {
    const { container } = render(
      <CardFace textOnPage>
        <span>x</span>
      </CardFace>,
    );
    expect(container.innerHTML).toContain('data-backdrop-plate');
  });

  it('draws a Card for a face:none card under solid', () => {
    const out = html('none', 'solid');
    expect(out).not.toBe(plain);
    expect(out).toContain('overflow-hidden');
  });

  it('draws a Card for a face:card card under transparent', () => {
    expect(html('card', 'transparent')).toContain('overflow-hidden');
  });
});
