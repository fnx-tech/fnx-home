import { Avatar, AvatarFallback, AvatarImage, Skeleton } from '@fenix/ui';
import { Globe } from 'lucide-react';
import { useState } from 'react';
import type { FavoriteSite, IconSize } from './options';
import { iconSrc } from './siteInfo';

/** The Fenix Avatar size of the favicon for each strip icon size. */
const SIZES = { sm: 'xs', md: 'sm', lg: 'md' } as const;

/** The site's favicon; the skeleton shows while it loads, a globe if it cannot be loaded (no letter marks). */
export function SiteIcon({
  site,
  size = 'sm',
  preview = false,
  className = '',
}: {
  site: FavoriteSite;
  size?: IconSize;
  preview?: boolean;
  /** Overrides the avatar's size (the site button's tile). */
  className?: string;
}) {
  const src = iconSrc(site);
  const [status, setStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  // a still preview loads no icon from another site; shipped ones (/favicons/...) are our own files
  const outside = src !== undefined && !src.startsWith('/');
  return (
    <Avatar shape="rounded" size={SIZES[size]} className={`shrink-0 ${className}`}>
      {/* no referrer: the visitor's page address must not go to every added site */}
      {!(preview && outside) && <AvatarImage src={src} alt="" referrerPolicy="no-referrer" onLoadingStatusChange={setStatus} />}
      <AvatarFallback>
        {status === 'error' ? <Globe aria-hidden className="size-1/2" /> : <Skeleton shape="round" size="sm" />}
      </AvatarFallback>
    </Avatar>
  );
}
