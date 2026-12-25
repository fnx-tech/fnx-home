import { Button } from '@fenix/ui';
import { LocateFixed } from 'lucide-react';
import type { WeatherPartProps } from './weatherParts';

/** "Use my location" as an icon button with its tooltip; the note after a refusal shows in the status line. */
export function WeatherLocateButton({ view, locate }: WeatherPartProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      shape="square"
      icon={LocateFixed}
      loading={locate.isLocating}
      aria-label={locate.isLocating ? view.labels.locating : view.labels.useLocation}
      tooltip={view.labels.useLocation}
      onClick={locate.onLocate}
    />
  );
}
