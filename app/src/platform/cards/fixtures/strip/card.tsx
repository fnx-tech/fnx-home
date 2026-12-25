import { Button } from '@fenix/ui';
import { defineCard } from '../../types';

interface StripOptions {
  name: string;
  showName: boolean;
}

export const card = defineCard({
  id: 'strip',
  nameKey: 'card.strip.name',
  sizes: [],
  startSize: { w: 4, h: 1 },
  freeResize: { minW: 2, maxW: 12, minH: 1, maxH: 4 },
  outside: [],
  options: {
    version: 1,
    defaults: { name: '', showName: true } satisfies StripOptions,
    Part: ({ value, onChange, locked, openKeys }) => {
      const summary = `name ${value.name} shown ${String(value.showName)} locked ${String(locked)} open ${openKeys.join(',')}`;
      return (
        <Button disabled={locked && !openKeys.includes('showName')} onClick={() => onChange({ ...value, showName: !value.showName })}>
          {summary}
        </Button>
      );
    },
  },
  copies: {
    builtIn: [
      { id: 'strip-ai', nameKey: 'card.strip.ai', options: { name: 'AI', showName: true }, locked: true },
      { id: 'strip-study', nameKey: 'card.strip.study', options: { name: 'Study', showName: false }, locked: true },
    ],
    openKeys: ['showName'],
  },
  render: (box) => {
    const summary = `${box.id} ${String(box.options.name)} ${box.w}x${box.h} ${box.size}`;
    return <div>{summary}</div>;
  },
});
