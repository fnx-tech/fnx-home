// The starting set: one well-known tool for each of the four widest uses (documents, images, developers, diagrams).
import type { Tool } from './tools';

export const RECOMMENDED_TOOL_IDS: readonly string[] = ['bentopdf', 'squoosh', 'it-tools', 'excalidraw'];

/** How many tools stand in when none of the recommended ones is in the list (a tool was removed). */
const FALLBACK_COUNT = 3;

/**
 * The recommended ids that exist in `tools`, in the list's own order of recommendation. Never empty while `tools` is not:
 * if every recommended tool is gone, the first few tools stand in.
 */
export function recommendedToolIds(tools: readonly Tool[]): string[] {
  const known = new Set(tools.map((tool) => tool.id));
  const ids = RECOMMENDED_TOOL_IDS.filter((id) => known.has(id));
  return ids.length > 0 ? [...ids] : tools.slice(0, FALLBACK_COUNT).map((tool) => tool.id);
}
