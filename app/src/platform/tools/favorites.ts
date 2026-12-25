import { recommendedToolIds } from './recommended';
import type { Tool } from './tools';

/** The visitor's starred tools, as a list of tool ids. */
export const FAVORITES_KEY = 'tools.favorites';
export const FAVORITES_VERSION = 1;

/**
 * The ids to use from a stored value: only tools that exist, each once, in the stored order. A value that is not a list, or
 * has no tool left, gives the recommended set, so the result is never empty (plan D13).
 */
export function resolveFavorites(stored: unknown, tools: readonly Tool[]): string[] {
  const ids = chosenFavorites(stored, tools);
  return ids.length > 0 ? ids : recommendedToolIds(tools);
}

/** The visitor's own choice from a stored value: existing tools only, each once. Empty when they have chosen none. */
export function chosenFavorites(stored: unknown, tools: readonly Tool[]): string[] {
  const known = new Set(tools.map((tool) => tool.id));
  return Array.isArray(stored) ? [...new Set(stored.filter((id): id is string => typeof id === 'string' && known.has(id)))] : [];
}
