import { Button, Combobox, Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@fenix/ui';
import { SortableItem, SortableList } from '@fenix/ui/sortable';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { Language } from '../../platform/language/languages';
import { nameCityIn, searchCities } from '../../platform/places/geocode';
import { cityDetail, cityName, MAX_PICKED, type PickedCity, pickedCities, type TimeGapOptions } from './options';

/** What the options sheet hands a card's Part (contracts section 1). */
interface PartProps {
  value: TimeGapOptions;
  onChange: (next: TimeGapOptions) => void;
  t: (key: string) => string;
  language: Language;
  locked: boolean;
}

export function TimeGapOptionsPart({ value, onChange, t, language, locked }: PartProps) {
  const cities = pickedCities(value);
  const picked = cities.map((c) => c.id);
  // The newest options this part has produced: the other-language lookup resolves after later edits.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  const emit = (next: TimeGapOptions) => {
    latest.current = next;
    onChange(next);
  };
  const set = (next: PickedCity[]) => emit({ ...latest.current, cities: next });
  const search = async (query: string, signal: AbortSignal) =>
    (await searchCities(query, language, signal))
      .filter((found) => !picked.includes(found.city.id))
      .map((found) => ({ value: found.city.id, label: found.label, data: found.city }));
  const full = picked.length >= MAX_PICKED;
  const sortLabel = (key: string) => t(`card.time-gap.sort.${key}`);

  return (
    <div className="flex flex-col gap-3">
      <Combobox
        value=""
        onValueChange={async (_, option) => {
          const found = option?.data;
          if (!found || picked.includes(found.id)) return;
          set([...pickedCities(latest.current), found]);
          const other = await nameCityIn(found, language === 'ar' ? 'en' : 'ar');
          if (!other) return;
          const now = latest.current;
          if (!pickedCities(now).some((c) => c.id === other.id)) return;
          emit({ ...now, cities: pickedCities(now).map((c) => (c.id === other.id ? other : c)) });
        }}
        search={search}
        searchDelayMs={300}
        placeholder={full ? t('card.time-gap.full') : t('card.time-gap.add')}
        searchPlaceholder={t('card.time-gap.search')}
        emptyText={t('card.time-gap.no-match')}
        aria-label={t('card.time-gap.add')}
        disabled={locked || full}
        locale={language}
      />
      <ItemGroup>
        <SortableList
          items={picked}
          onReorder={(next) => !locked && set(next.flatMap((id) => cities.find((c) => c.id === id) ?? []))}
          layout="column"
          disabled={locked}
          language={language}
          labels={{
            itemRole: sortLabel('role'),
            instructions: sortLabel('instructions'),
            pickedUp: sortLabel('picked-up'),
            moved: sortLabel('moved'),
            dropped: sortLabel('dropped'),
            cancelled: sortLabel('cancelled'),
          }}
        >
          {cities.map((city) => (
            <SortableItem key={city.id} id={city.id} label={cityName(city, language)}>
              <Item size="sm" variant="outline">
                <ItemContent>
                  <ItemTitle>{cityName(city, language)}</ItemTitle>
                  {cityDetail(city, language) && <ItemDescription>{cityDetail(city, language)}</ItemDescription>}
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="ghost"
                    size="sm"
                    shape="square"
                    icon={X}
                    tooltip={t('card.time-gap.remove')}
                    aria-label={`${t('card.time-gap.remove')}: ${cityName(city, language)}`}
                    disabled={locked}
                    onClick={() => set(cities.filter((c) => c.id !== city.id))}
                  />
                </ItemActions>
              </Item>
            </SortableItem>
          ))}
        </SortableList>
      </ItemGroup>
    </div>
  );
}
