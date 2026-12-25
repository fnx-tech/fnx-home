import { type RefObject, useEffect, useRef } from 'react';

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

const reachable = (element: HTMLElement) =>
  !element.hasAttribute('disabled') && element.getAttribute('tabindex') !== '-1' && !element.closest('[hidden], [inert]');

const reachableIn = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(reachable);

/**
 * Makes `target` behave as a modal: focus moves onto it when it mounts, Tab and Shift+Tab wrap inside it, and Escape calls `onEscape`
 * unless an open dropdown or popup inside it already took the key. When it unmounts, focus returns to what held it before, or to the page's first control.
 * `target` needs `tabIndex={-1}`.
 */
export function useModalFocus(target: RefObject<HTMLElement | null>, onEscape: () => void) {
  const onEscapeRef = useRef(onEscape);
  // Runs before the effect below on the same commit, so the key handler never sees an older callback.
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    const root = target.current;
    if (!root) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        if (root.querySelector('[aria-expanded="true"]')) return;
        event.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const active = document.activeElement;
      // A popup rendered outside the target (a dropdown's list) runs its own Tab.
      if (active && active !== document.body && !root.contains(active)) return;
      const stops = reachableIn(root);
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && (active === first || active === root || !active || active === document.body)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || active === document.body || !active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      // The page behind the target is inert until the target is gone, so focus waits a tick.
      setTimeout(() => {
        // Whatever took the focus meanwhile keeps it.
        if (document.activeElement && document.activeElement !== document.body) return;
        if (before && before !== document.body && before.isConnected && !before.closest('[inert]')) {
          before.focus();
        } else {
          reachableIn(document.body)[0]?.focus();
        }
      }, 0);
    };
  }, [target]);
}
