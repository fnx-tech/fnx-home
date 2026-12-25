import type { WeatherView } from './weatherView';

/** What every size of the card receives: the view, and the "Use my location" action with its state. */
export interface WeatherPartProps {
  view: WeatherView;
  locate: {
    onLocate: () => void;
    isLocating: boolean;
    /** The word saying the location was refused, when it was. */
    note: string | undefined;
  };
}
