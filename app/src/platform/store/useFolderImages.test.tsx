import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLDER_ACCESS_EVENT, FolderAccessError, listFolderImages, requestFolderAccess } from './folderArea';
import { useFolderImages } from './useFolderImages';

vi.mock('./folderArea', async (original) => ({
  ...(await original<typeof import('./folderArea')>()),
  listFolderImages: vi.fn(),
  requestFolderAccess: vi.fn(),
}));

const list = vi.mocked(listFolderImages);
const request = vi.mocked(requestFolderAccess);
let allowed: ReturnType<typeof useFolderImages>['allow'] | undefined;

function Probe({ id }: { id: string | undefined }) {
  const { state, urls, allow } = useFolderImages(id);
  allowed = allow;
  return <output>{`${state}:${urls.join(',')}`}</output>;
}

const flush = () => act(async () => undefined);

describe('useFolderImages', () => {
  const revoke = vi.fn();
  beforeEach(() => {
    URL.revokeObjectURL = revoke;
  });
  afterEach(() => {
    cleanup();
    revoke.mockReset();
    list.mockReset();
    request.mockReset();
  });

  it('revokes the pictures when the folder changes and when it unmounts', async () => {
    list.mockResolvedValueOnce(['blob:a1', 'blob:a2']).mockResolvedValueOnce(['blob:b1']);
    const view = render(<Probe id="a" />);
    await flush();
    expect(screen.getByRole('status').textContent).toBe('ready:blob:a1,blob:a2');
    view.rerender(<Probe id="b" />);
    await flush();
    expect(revoke.mock.calls.map(([url]) => url)).toEqual(['blob:a1', 'blob:a2']);
    view.unmount();
    expect(revoke).toHaveBeenLastCalledWith('blob:b1');
  });

  it('revokes a listing that arrives after the folder changed', async () => {
    let finish: (urls: string[]) => void = () => undefined;
    list.mockReturnValueOnce(new Promise((resolve) => (finish = resolve))).mockResolvedValueOnce([]);
    const view = render(<Probe id="a" />);
    view.rerender(<Probe id="b" />);
    await flush();
    await act(async () => finish(['blob:late']));
    expect(revoke).toHaveBeenCalledWith('blob:late');
  });

  it('tells a folder that needs permission, a missing one and a failure apart', async () => {
    list.mockRejectedValueOnce(new FolderAccessError('permission'));
    const view = render(<Probe id="a" />);
    await flush();
    expect(screen.getByRole('status').textContent).toBe('needs-permission:');
    list.mockRejectedValueOnce(new FolderAccessError('missing'));
    view.rerender(<Probe id="b" />);
    await flush();
    expect(screen.getByRole('status').textContent).toBe('missing:');
    list.mockRejectedValueOnce(new Error('database'));
    view.rerender(<Probe id="c" />);
    await flush();
    expect(screen.getByRole('status').textContent).toBe('failed:');
  });

  it('answers allow() without rejecting and lists once when access is granted', async () => {
    list.mockRejectedValueOnce(new FolderAccessError('permission')).mockResolvedValueOnce(['blob:x']);
    render(<Probe id="a" />);
    await flush();
    request.mockResolvedValueOnce('denied');
    expect(await allowed?.()).toBe('denied');
    request.mockResolvedValueOnce('failed');
    expect(await allowed?.()).toBe('failed');
    expect(list).toHaveBeenCalledTimes(1);
    request.mockImplementationOnce(async () => {
      globalThis.dispatchEvent(new Event(FOLDER_ACCESS_EVENT));
      return 'granted';
    });
    await act(async () => {
      await allowed?.();
    });
    expect(list).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status').textContent).toBe('ready:blob:x');
  });
});
