import { type Tool, type ToolCategory, usedCategories } from '../../platform/tools/tools';

/** The categories that hold at least one of `ids`, in the homepage order: what the visitor has already starred. */
export function categoriesOfTools(ids: readonly string[], tools: readonly Tool[]): ToolCategory[] {
  const starred = new Set(ids);
  return usedCategories(tools.filter((tool) => starred.has(tool.id)));
}

/** The tools of the chosen categories; every tool when none is chosen. */
export function toolsOfCategories(categories: readonly ToolCategory[], tools: readonly Tool[]): Tool[] {
  return categories.length === 0 ? [...tools] : tools.filter((tool) => categories.includes(tool.category));
}

/** The ticked tools that are still on offer, in the list's order. Ticks of tools the visitor can no longer see are dropped. */
export function tickedOnOffer(ticked: readonly string[], offered: readonly Tool[]): string[] {
  return offered.filter((tool) => ticked.includes(tool.id)).map((tool) => tool.id);
}
