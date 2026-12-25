import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasFolderAccess, type PickResult, pickFolder, removeFolder, requestFolderAccess } from './folderArea';
import { FolderPicker, type FolderPickerLabels } from './folderAreaPicker';

vi.mock('./folderArea', () => ({
  canRememberFolder: () => true,
  hasFolderAccess: vi.fn(),
  pickFolder: vi.fn(),
  removeFolder: vi.fn(),
  requestFolderAccess: vi.fn(),
}));

const pick = vi.mocked(pickFolder);
const remove = vi.mocked(removeFolder);
const access = vi.mocked(hasFolderAccess);
const ask = vi.mocked(requestFolderAccess);

const labels: FolderPickerLabels = {
  choose: 'Choose',
  change: 'Change',
  allow: 'Allow',
  summary: (name, count) => `${name} ${count}`,
  busy: 'Busy',
  empty: 'Empty',
  cancelled: 'Cancelled',
  denied: 'Denied',
  failed: 'Failed',
};
const old = { id: 'old', name: 'Old', count: 3 };
const fresh = { id: 'new', kind: 'handle' as const, name: 'New', count: 5 };
const flush = () => act(async () => undefined);

async function press(label: string, result: PickResult, onChange = vi.fn()) {
  access.mockResolvedValue(true);
  remove.mockResolvedValue(undefined);
  pick.mockResolvedValueOnce(result);
  render(<FolderPicker folder={old} onChange={onChange} labels={labels} language="en" />);
  await flush();
  fireEvent.click(screen.getByRole('button', { name: label }));
  await flush();
  return onChange;
}

describe('FolderPicker', () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it.each([
    ['cancelled', 'Cancelled'],
    ['empty', 'Empty'],
    ['denied', 'Denied'],
    ['failed', 'Failed'],
  ] as const)('shows its own words for "%s" and keeps the old folder', async (status, words) => {
    const onChange = await press('Change', { status });
    expect(screen.getByText(words)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('hands over the new folder and then removes the old one', async () => {
    const onChange = await press('Change', { status: 'picked', folder: fresh });
    expect(onChange).toHaveBeenCalledWith(fresh);
    expect(remove).toHaveBeenCalledWith('old');
    expect(onChange.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0] ?? 0);
  });

  it('does not reject when removing the old folder fails', async () => {
    remove.mockRejectedValue(new Error('blocked'));
    const onChange = vi.fn();
    access.mockResolvedValue(true);
    pick.mockResolvedValueOnce({ status: 'picked', folder: fresh });
    render(<FolderPicker folder={old} onChange={onChange} labels={labels} language="en" />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    await flush();
    expect(onChange).toHaveBeenCalledWith(fresh);
  });

  it('removes the new copies and reports failure when the new folder cannot be saved', async () => {
    const onChange = vi.fn(() => {
      throw new Error('storage full');
    });
    await press('Change', { status: 'picked', folder: fresh }, onChange);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('new');
    expect(screen.getByText('Failed')).toBeTruthy();
  });

  it('treats a rejected pick as a failure', async () => {
    access.mockResolvedValue(true);
    pick.mockRejectedValueOnce(new Error('boom'));
    render(<FolderPicker folder={old} onChange={vi.fn()} labels={labels} language="en" />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    await flush();
    expect(screen.getByText('Failed')).toBeTruthy();
  });

  it('asks again for a remembered folder after a reload and reports a refusal or a failure', async () => {
    access.mockResolvedValue(false);
    ask.mockResolvedValueOnce('denied').mockRejectedValueOnce(new Error('no activation')).mockResolvedValueOnce('granted');
    render(<FolderPicker folder={old} onChange={vi.fn()} labels={labels} language="en" />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await flush();
    expect(screen.getByText('Denied')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await flush();
    expect(screen.getByText('Failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await flush();
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull();
  });
});
