/**
 * The base address of our server. Empty in local development and tests: the server answers only `https://fnx.tools`, and a
 * local page or a test run must not reach the live one. While it is empty the client makes no request, and answers from the
 * fixtures only where `usesFixtures` allows it.
 */
export const SERVER_BASE: string = import.meta.env.DEV ? '' : 'https://fnx.tools/api';

/** Sample answers stand in for a missing server in local development and tests only, never in a built site. */
export function usesFixtures(base: string = SERVER_BASE, isDev: boolean = import.meta.env.DEV): boolean {
  return base === '' && isDev;
}

/** True when a server answer can exist: the server's address is set, or sample answers stand in for it. */
export function serverAnswers(base: string = SERVER_BASE, isDev: boolean = import.meta.env.DEV): boolean {
  return base !== '' || usesFixtures(base, isDev);
}

/** A call is given up after this long (plan C2); the last kept answer is shown instead. */
export const TIMEOUT_MS = 8_000;
