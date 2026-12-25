import { Code, EyeOff, FileText, GraduationCap, Image, type LucideIcon, MonitorCheck, ShieldCheck, Sparkles, Workflow } from 'lucide-react';
import type { Tool, ToolCategory } from '../../platform/tools/tools';

export const CATEGORY_ICONS: Record<ToolCategory, LucideIcon> = {
  students: GraduationCap,
  documents: FileText,
  images: Image,
  developers: Code,
  security: ShieldCheck,
  diagrams: Workflow,
  everyday: Sparkles,
  'device-tests': MonitorCheck,
  privacy: EyeOff,
};

/** A tool's fallback icon, the category's: the tile draws the tool's own picture (`tool.icon`) when it has one and it loads. */
export function toolIcon(tool: Tool): LucideIcon {
  return CATEGORY_ICONS[tool.category];
}
