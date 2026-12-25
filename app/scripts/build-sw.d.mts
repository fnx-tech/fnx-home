export const SW_NAME: string;
export function listFiles(dir: string): string[];
export function asPathname(file: string): string;
export function openingFiles(indexHtml: string): string[];
export function planCache(files: string[], indexHtml: string): { core: string[]; listed: string[] };
export function versionOf(entries: Iterable<[string, Uint8Array | string]>): string;
export function serviceWorkerSource(plan: { version: string; core: string[]; listed: string[] }, runtime?: string): string;
export function writeServiceWorker(dist: string): { version: string; core: string[]; listed: string[] };
