import { FenixAppProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyUpdate, CHECK_EVERY_MS, scheduleChecks, startUpdates, type WorkerContainer, watchForWaiting } from './swUpdates';
import { UpdatePrompt } from './UpdatePrompt';

/** A worker, a registration and a container that behave like the browser's, with the events a test fires by hand. */
function fakeWorld({ controlled = true, waiting = false } = {}) {
  const worker = (state: string) => {
    const listeners = new Set<() => void>();
    return {
      state,
      postMessage: vi.fn(),
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      fire: () => {
        for (const listener of listeners) listener();
      },
    };
  };
  const found = new Set<() => void>();
  const registration = {
    waiting: waiting ? worker('installed') : null,
    installing: null as ReturnType<typeof worker> | null,
    update: vi.fn(async () => undefined),
    addEventListener: (_: string, listener: () => void) => found.add(listener),
    removeEventListener: (_: string, listener: () => void) => found.delete(listener),
  };
  const changes = new Set<() => void>();
  const container = {
    controller: controlled ? ({} as ServiceWorker) : null,
    register: vi.fn(async () => registration as unknown as ServiceWorkerRegistration),
    addEventListener: (_: string, listener: () => void) => changes.add(listener),
    removeEventListener: (_: string, listener: () => void) => changes.delete(listener),
  };
  return {
    worker,
    registration,
    container: container as unknown as WorkerContainer,
    spy: container,
    foundUpdate: () => {
      for (const listener of found) listener();
    },
    takeOver: () => {
      for (const listener of [...changes]) listener();
    },
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('watching for a new version', () => {
  it('reports a version that is already waiting', () => {
    const world = fakeWorld({ waiting: true });
    const onWaiting = vi.fn();
    watchForWaiting(world.registration as unknown as ServiceWorkerRegistration, world.container, onWaiting);
    expect(onWaiting).toHaveBeenCalledWith(world.registration.waiting);
  });

  it('reports a version that finishes installing while the page runs', () => {
    const world = fakeWorld();
    const onWaiting = vi.fn();
    watchForWaiting(world.registration as unknown as ServiceWorkerRegistration, world.container, onWaiting);
    const next = world.worker('installing');
    world.registration.installing = next;
    world.foundUpdate();
    expect(onWaiting).not.toHaveBeenCalled();
    next.state = 'installed';
    next.fire();
    expect(onWaiting).toHaveBeenCalledWith(next);
  });

  it('does not call the very first install an update', () => {
    const world = fakeWorld({ controlled: false, waiting: true });
    const onWaiting = vi.fn();
    watchForWaiting(world.registration as unknown as ServiceWorkerRegistration, world.container, onWaiting);
    const first = world.worker('installing');
    world.registration.installing = first;
    world.foundUpdate();
    first.state = 'installed';
    first.fire();
    expect(onWaiting).not.toHaveBeenCalled();
  });
});

describe('the checks', () => {
  it('look on opening and every 6 hours, and stop when told', () => {
    vi.useFakeTimers();
    const { registration } = fakeWorld();
    const stop = scheduleChecks(registration);
    expect(CHECK_EVERY_MS).toBe(6 * 60 * 60_000);
    expect(registration.update).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CHECK_EVERY_MS - 1);
    expect(registration.update).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(registration.update).toHaveBeenCalledTimes(2);
    stop();
    vi.advanceTimersByTime(CHECK_EVERY_MS * 3);
    expect(registration.update).toHaveBeenCalledTimes(2);
  });

  it('ignore a check that fails offline', async () => {
    const { registration } = fakeWorld();
    registration.update.mockRejectedValueOnce(new Error('offline'));
    scheduleChecks(registration);
    await Promise.resolve();
    expect(registration.update).toHaveBeenCalledOnce();
  });

  it('register the worker at /sw.js, and a failed registration leaves the page as it was', async () => {
    const world = fakeWorld();
    await startUpdates(world.container, vi.fn());
    expect(world.spy.register).toHaveBeenCalledWith('/sw.js');
    world.spy.register.mockRejectedValueOnce(new Error('blocked'));
    await expect(startUpdates(world.container, vi.fn())).resolves.toBeDefined();
  });
});

describe('taking the update', () => {
  it('asks the waiting worker to take over and reloads once it has', async () => {
    const world = fakeWorld();
    const waiting = world.worker('installed');
    const reload = vi.fn();
    const done = applyUpdate(waiting as unknown as ServiceWorker, world.container, reload);
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).not.toHaveBeenCalled();
    world.takeOver();
    world.takeOver();
    await done;
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('UpdatePrompt', () => {
  function mount(world: ReturnType<typeof fakeWorld>, options: { enabled?: boolean; reload?: () => void } = {}) {
    return render(
      <FenixAppProvider brand="fenix" style="soft">
        <UpdatePrompt
          language="en"
          appName="fnx.tools"
          container={world.container}
          enabled={options.enabled ?? true}
          reload={options.reload}
        />
      </FenixAppProvider>,
    );
  }

  it('shows nothing while no new version waits', async () => {
    const world = fakeWorld();
    mount(world);
    await act(async () => undefined);
    expect(world.spy.register).toHaveBeenCalledWith('/sw.js');
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
  });

  it('shows the bar when a version waits, and Reload hands over and reloads the page', async () => {
    const world = fakeWorld({ waiting: true });
    const reload = vi.fn();
    mount(world, { reload });
    const button = await screen.findByRole('button', { name: 'Reload' });
    fireEvent.click(button);
    expect(world.registration.waiting?.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    await act(async () => world.takeOver());
    expect(reload).toHaveBeenCalledOnce();
  });

  it('registers nothing when switched off (development)', async () => {
    const world = fakeWorld();
    mount(world, { enabled: false });
    await act(async () => undefined);
    expect(world.spy.register).not.toHaveBeenCalled();
  });
});
