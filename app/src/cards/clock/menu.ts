import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import { type ClockOptions, FACES, readOptions } from './options';

/** The clock's rows in its right-click menu: the face, and 24-hour or AM/PM. */
export function clockMenu(box: CardMenuBox<ClockOptions>, tools: CardMenuTools<ClockOptions>): CardMenuItem[] {
  const options = readOptions(box.options);
  return [
    {
      type: 'sub',
      id: 'face',
      label: box.t('card.clock.face'),
      items: [
        {
          type: 'radio',
          id: 'face-choice',
          value: options.face,
          choices: FACES.map((face) => ({ value: face, label: box.t(`card.clock.face-${face}`) })),
          onSelect: (value) => {
            const face = FACES.find((candidate) => candidate === value);
            if (face) tools.setOptions({ ...options, face });
          },
        },
      ],
    },
    {
      type: 'check',
      id: 'hour12',
      label: box.t('card.clock.time-12'),
      checked: options.hour12,
      onSelect: (next) => tools.setOptions({ ...options, hour12: next }),
    },
  ];
}
