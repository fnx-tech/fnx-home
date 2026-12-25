import type { DeviceStore } from '../store/DeviceStore';
import { useStoredValue } from '../store/useStoredValue';
import { CHOICE_KEY, createUsage, readChoice, USAGE_VERSION, type Usage, usage } from './usage';

export interface UseUsageReturn {
  /** False only after a "no". */
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  usage: Usage;
}

/** Whether counting is on, live. With a `store` of its own (tests) it counts on that store. */
export function useUsage(store?: DeviceStore, own?: Usage): UseUsageReturn {
  const counting = own ?? (store ? createUsage({ store }) : usage);
  const answer = useStoredValue<unknown>(CHOICE_KEY, { version: USAGE_VERSION, store });
  return { enabled: readChoice(answer.value) !== 'no', setEnabled: counting.setEnabled, usage: counting };
}
