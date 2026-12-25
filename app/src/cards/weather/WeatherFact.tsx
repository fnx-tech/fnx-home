import { Text, Tooltip, TooltipContent, TooltipTrigger } from '@fenix/ui';
import { Droplet, Droplets, Eye, Gauge, type LucideIcon, Navigation2, SunMedium, Thermometer, Umbrella, Wind } from 'lucide-react';
import type { WeatherFact as Fact, WeatherView } from './weatherView';

/** The icon that names each fact on the face (UI-K2); its word is there for screen readers and shows as the tooltip. */
const ICONS: Record<Fact['id'], LucideIcon> = {
  'feels-like': Thermometer,
  wind: Wind,
  humidity: Droplets,
  rain: Umbrella,
  uv: SunMedium,
  gusts: Wind,
  'dew-point': Droplet,
  pressure: Gauge,
  visibility: Eye,
};

/** One measured value after its icon; the wind's icon is an arrow turned the way it blows. */
export function WeatherFact({ fact, wind }: { fact: Fact; wind?: WeatherView['wind'] }) {
  const Icon = ICONS[fact.id];
  const arrow = fact.id === 'wind' ? wind : undefined;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex min-w-0 items-center gap-1">
          <span className="sr-only">{fact.label}</span>
          {arrow ? (
            <span role="img" aria-label={arrow.from} className="inline-flex shrink-0" style={{ rotate: `${arrow.towards}deg` }}>
              <Navigation2 className="size-3" aria-hidden />
            </span>
          ) : (
            <Icon className="size-3 shrink-0" aria-hidden />
          )}
          <Text size="xs" weight="semibold" numeric className="truncate">
            {fact.value}
          </Text>
        </span>
      </TooltipTrigger>
      <TooltipContent>{fact.label}</TooltipContent>
    </Tooltip>
  );
}
