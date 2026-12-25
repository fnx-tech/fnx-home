import type { ReactNode } from 'react';

/** The box an engine's Render draws into: fixed behind the whole page, below every sibling, never taking a pointer. */
export function BackgroundLayer({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[-1] overflow-hidden">
      {children}
    </div>
  );
}
