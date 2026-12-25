import type { DeviceStore } from '../store/DeviceStore';
import { useStoredValue } from '../store/useStoredValue';
import { chosenFavorites, FAVORITES_KEY, FAVORITES_VERSION, resolveFavorites } from './favorites';
import { listTools, type Tool } from './tools';

export interface UseToolFavoritesReturn {
  /** The starred tool ids; the recommended set while the visitor has chosen none. Never empty. */
  favorites: string[];
  /** True once the visitor's own choice is kept, false while the recommended set stands in. */
  chosen: boolean;
  /** Keeps `ids`; an empty list (or one with no known tool) keeps the recommended set instead. */
  setFavorites: (ids: readonly string[]) => void;
}

/** The starred tools, kept on the device (`tools.favorites`). */
export function useToolFavorites(store?: DeviceStore, tools: readonly Tool[] = listTools()): UseToolFavoritesReturn {
  const { value, setValue } = useStoredValue<string[]>(FAVORITES_KEY, { version: FAVORITES_VERSION, store });
  return {
    favorites: resolveFavorites(value, tools),
    chosen: chosenFavorites(value, tools).length > 0,
    setFavorites: (ids) => {
      setValue(resolveFavorites(ids, tools));
    },
  };
}
