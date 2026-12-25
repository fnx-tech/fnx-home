import { useEffect } from 'react';

const handlers = new Map<string, Set<() => void>>();
const keyOf = (id: string, command: string) => `${id}\u0000${command}`;

/** Tells the card or copy `id` to run `command`; nothing happens when no card on the page listens. */
export function sendCardCommand(id: string, command: string): void {
  for (const handler of [...(handlers.get(keyOf(id, command)) ?? [])]) handler();
}

/** A card listens for a command its right-click menu sends (`tools.send`): the work stays in the card, which owns the state. */
export function useCardCommand(id: string, command: string, handler: () => void): void {
  useEffect(() => {
    const key = keyOf(id, command);
    const set = handlers.get(key) ?? new Set<() => void>();
    set.add(handler);
    handlers.set(key, set);
    return () => {
      set.delete(handler);
      if (set.size === 0) handlers.delete(key);
    };
  }, [id, command, handler]);
}
