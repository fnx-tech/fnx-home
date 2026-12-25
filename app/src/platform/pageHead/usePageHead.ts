import { useEffect } from 'react';
import { applyPageHead } from './applyPageHead';
import type { PageHead } from './headText';

/** Keeps the document head in step with the page and its language. */
export function usePageHead({ path, title, description }: PageHead): void {
  useEffect(() => applyPageHead({ path, title, description }), [path, title, description]);
}
