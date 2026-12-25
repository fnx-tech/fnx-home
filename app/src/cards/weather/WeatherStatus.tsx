import { Text } from '@fenix/ui';
import type { WeatherView } from './weatherView';

/**
 * The line under the weather: "Updated 5 min ago", "Could not update" when the last try failed (FT-C6), or the note
 * that the location was refused.
 */
export function WeatherStatus({ status, note }: { status: WeatherView['status']; note?: string }) {
  const warning = note ?? status.failed;
  return (
    <Text size="xs" weight="normal" tone={warning ? 'warning' : undefined} role="status" className="truncate">
      {warning ?? status.updated}
    </Text>
  );
}
