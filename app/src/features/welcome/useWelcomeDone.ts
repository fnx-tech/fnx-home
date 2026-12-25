import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { WELCOME_DONE_KEY, WELCOME_DONE_VERSION } from './welcomeState';

export interface UseWelcomeDoneReturn {
  /** True once the step has been finished or dismissed for good. */
  done: boolean;
  markDone: () => void;
  /** Shows the step again. */
  runAgain: () => void;
}

export function useWelcomeDone(store?: DeviceStore): UseWelcomeDoneReturn {
  const { value, setValue, removeValue } = useStoredValue<true>(WELCOME_DONE_KEY, { version: WELCOME_DONE_VERSION, store });
  return {
    done: value === true,
    markDone: () => {
      setValue(true);
    },
    runAgain: removeValue,
  };
}
