import type { OrderId } from './slideshowValue';

export interface SlideshowPlayer {
  /** The picture to show in time slot `slot` (the number of intervals since 1970). Random order consumes it: no picture comes twice until all have shown. */
  pick: (slot: number) => number;
  /** The picture `pick` would give for `slot`, without consuming it; used to preload. */
  peek: (slot: number) => number;
}

function shuffled(count: number, random: () => number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

/**
 * Chooses which picture comes next. In order, the picture follows the clock (slot modulo count), so a visit after an hour or a day shows the
 * picture that belongs to that time. Random deals the pictures like a shuffled deck.
 */
export function createPlayer(count: number, order: OrderId, random: () => number = Math.random): SlideshowPlayer {
  if (count <= 1) return { pick: () => 0, peek: () => 0 };
  if (order === 'sequence') {
    const at = (slot: number) => ((slot % count) + count) % count;
    return { pick: at, peek: at };
  }
  let queue: number[] = [];
  let last = -1;
  const refill = () => {
    queue = shuffled(count, random);
    // The first of a new deal must not repeat the picture just shown.
    if (queue[0] === last) queue.push(queue.shift() as number);
  };
  return {
    pick: () => {
      if (queue.length === 0) refill();
      last = queue.shift() as number;
      return last;
    },
    peek: () => {
      if (queue.length === 0) refill();
      return queue[0] as number;
    },
  };
}
