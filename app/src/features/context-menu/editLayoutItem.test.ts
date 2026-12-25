import { describe, expect, it, vi } from 'vitest';
import { menuItems, NO_TARGET, type PageActions } from './items';

describe('the page menu', () => {
  it('draws Edit layout as a plain item like its neighbours, which toggles editing', () => {
    const setEditing = vi.fn();
    const actions = {
      t: (key: string) => key,
      language: 'en',
      editing: false,
      setEditing,
      mode: { mode: 'system' },
    } as unknown as PageActions;
    const edit = menuItems(NO_TARGET, actions).find((item) => 'id' in item && item.id === 'edit-layout');
    expect(edit?.type).toBe('item');
    if (edit?.type === 'item') edit.onSelect();
    expect(setEditing).toHaveBeenCalledWith(true);
  });
});
