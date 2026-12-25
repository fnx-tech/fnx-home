import { Button, Heading, Popover, PopoverContent, PopoverTrigger, Text } from '@fenix/ui';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import type { Language } from '../../platform/language/languages';
import { wordFor } from '../../platform/language/words';
import { InviteButtons } from './InviteButtons';
import { visitorWords } from './words';

/** Edit opens a small panel under the pencil that says where editing comes from and offers both ways. */
export function EditPopover({ language }: { language: Language }) {
  const [open, setOpen] = useState(false);
  const t = visitorWords(language);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={open ? 'solid' : 'ghost'}
          tone={open ? 'secondary' : undefined}
          size="md"
          shape="square"
          icon={Pencil}
          aria-pressed={open}
          aria-label={wordFor(language, 'layout.edit')}
        />
      </PopoverTrigger>
      <PopoverContent size="md" align="end">
        <div className="flex flex-col gap-3">
          <Heading as="h2" size="group">
            {t('edit.title')}
          </Heading>
          <Text>{t('edit.text')}</Text>
          <InviteButtons language={language} stacked />
        </div>
      </PopoverContent>
    </Popover>
  );
}
