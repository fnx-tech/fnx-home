import { Avatar, AvatarFallback, AvatarImage, Button, Text } from '@fenix/ui';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * The widget's button is a Fenix Button of the default variant (fill, edge, shadow, corners and focus ring from the style); only layout is set on it (UI-U2). 36 px tall with a 24 px round tile, as much padding before the
 * tile as above it, 8 px between the tile and the label and 12 px after it; logical, so it mirrors in Arabic.
 */
const BUTTON = 'shrink-0 gap-2 py-0';

/** The tile's colours: `light` on a primary button, `solid` (primary) on a light tile, `soft` in lists. */
const TILE_TONE = {
  light: 'bg-primary-foreground text-primary',
  solid: 'bg-primary text-primary-foreground',
  soft: 'bg-primary/10 text-primary',
} as const;

/** A tool's own icon sits on a light tile with a fine edge, whatever the tone, so any picture reads on any fill. */
const IMAGE_TILE = 'bg-primary-foreground text-primary ring-1 ring-border';

/**
 * The tile an icon sits on: the tool's own icon (`image`, a file of ours under /tool-icons/) when it has one and it
 * loads, else `icon`, the category's. A square with the style's card corner at the Avatar step of its size (40 px takes
 * `md`, 32 px `sm`, smaller `xs`), so a square favicon is not clipped. Inside a Button the glyph takes the Button's `iconSize`.
 */
export function IconTile({
  icon: Icon,
  image,
  tone = 'light',
  className = 'size-6',
}: {
  icon: LucideIcon;
  image?: string;
  tone?: keyof typeof TILE_TONE;
  className?: string;
}) {
  const sizes = className.split(' ');
  const corner = sizes.includes('size-10') ? 'rounded-cards-md' : sizes.includes('size-8') ? 'rounded-cards-sm' : 'rounded-cards-xs';
  return (
    <span
      aria-hidden="true"
      data-part="tile"
      className={`inline-flex shrink-0 items-center justify-center ${corner} ${image === undefined ? TILE_TONE[tone] : IMAGE_TILE} ${className}`}
    >
      {image === undefined ? (
        <Icon className="size-3.5" strokeWidth={2.25} />
      ) : (
        <Avatar shape="rounded" size="xs" className="size-2/3">
          <AvatarImage src={image} alt="" className="object-contain" />
          <AvatarFallback>
            <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
          </AvatarFallback>
        </Avatar>
      )}
    </span>
  );
}

interface ToolButtonProps {
  icon: LucideIcon;
  /** The tool's own icon, when it has one. */
  image?: string;
  label: string;
  href?: string;
  /** A shelf too short for the 36 px button: the next size down (32 px). */
  compact?: boolean;
  onClick?: () => void;
}

/** A category or a chosen tool: the tile, then the label. A link when `href` is given, a button otherwise; `onClick` runs on either. */
export function ToolButton({ icon, image, label, href, compact = false, onClick }: ToolButtonProps) {
  const body = (
    <>
      <IconTile icon={icon} image={image} />
      <Text size="sm" weight="medium">
        {label}
      </Text>
    </>
  );
  const className = `${BUTTON} ps-1.5 pe-3`;
  if (href)
    return (
      <Button asChild size={compact ? 'sm' : 'md'} iconSize="sm" className={className} onClick={onClick}>
        <a href={href}>{body}</a>
      </Button>
    );
  return (
    <Button size={compact ? 'sm' : 'md'} iconSize="sm" className={className} onClick={onClick}>
      {body}
    </Button>
  );
}

/** The count on "All tools": the number in `text-primary` on a `bg-primary-foreground` pill, the pair the tile uses, so it reads on every style's button in both modes (`Text tone="primary"` is the page's red, pale in dark). */
export function Count({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-pill bg-primary-foreground px-1.5 text-primary" data-part="count">
      <Text as="span" size="xs" weight="medium">
        {children}
      </Text>
    </span>
  );
}

/** "All tools" beside the buttons: the same height and fill, no icon, the label and a count badge. */
export function AllButton({
  label,
  count,
  compact = false,
  onClick,
}: {
  label: string;
  count: number;
  compact?: boolean;
  onClick: () => void;
}) {
  return (
    <Button size={compact ? 'sm' : 'md'} iconSize="sm" className={`${BUTTON} ps-3 pe-1.5`} onClick={onClick}>
      <Text size="sm" weight="medium">
        {label}
      </Text>
      <Count>{count}</Count>
    </Button>
  );
}
