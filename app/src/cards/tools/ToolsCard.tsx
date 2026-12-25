import { useEffect, useRef, useState } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { listTools } from '../../platform/tools/tools';
import { useToolFavorites } from '../../platform/tools/useToolFavorites';
import { ChooserDialog } from './ChooserDialog';
import { readOptions, startFromStars, type ToolsOptions, toggleFavorite } from './options';
import { ToolsView } from './ToolsView';

export function ToolsCard({ box }: { box: CardBox<ToolsOptions> }) {
  const tools = listTools();
  const { favorites, chosen } = useToolFavorites(undefined, tools);
  const options = startFromStars(readOptions(box.options), chosen ? favorites : []);
  const [choosing, setChoosing] = useState(false);
  // the newest options this card has stored: several ticks in the open chooser land before the page re-renders
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const { setOptions } = box;
  // the chooser opens from the face when the card can store its options; otherwise (or in the gallery) the options sheet is the way
  const choose = box.preview ? undefined : setOptions ? () => setChoosing(true) : box.openOptions;
  return (
    <>
      <ToolsView
        t={box.t}
        language={box.language}
        w={box.w}
        h={box.h}
        tools={tools}
        options={options}
        favorites={favorites}
        surface={box.surface}
        surfaceColor={box.surfaceColor}
        openOptions={choose}
      />
      {setOptions && !box.preview && (
        <ChooserDialog
          open={choosing}
          onOpenChange={setChoosing}
          tools={tools}
          chosen={options.favorites}
          onToggle={(id, on) => {
            const next = toggleFavorite(latest.current, id, on);
            latest.current = next;
            setOptions(next);
          }}
          language={box.language}
          t={box.t}
        />
      )}
    </>
  );
}
