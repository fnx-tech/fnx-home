import { useEffect, useState } from 'react';

/** A number that goes up each time the visitor comes back to the page, so a list read earlier is read again (after allowing, or after changing bookmarks). */
export function useReturnCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const bump = () => {
      if (document.visibilityState !== 'hidden') setCount((n) => n + 1);
    };
    window.addEventListener('focus', bump);
    document.addEventListener('visibilitychange', bump);
    return () => {
      window.removeEventListener('focus', bump);
      document.removeEventListener('visibilitychange', bump);
    };
  }, []);
  return count;
}
