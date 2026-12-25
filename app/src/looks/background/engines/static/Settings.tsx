import { Button, Card, Field, FieldError, FieldLabel, FileInput, Input, Separator, Text } from '@fenix/ui';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Language } from '../../../../platform/language/languages';
import { type BackgroundPicture, filesOf, isWebAddress } from '../../backgroundChoice';
import type { BackgroundSettingsProps, EngineWords } from '../../backgroundEngine';
import { ChoiceTile } from '../../ChoiceTile';
import { deleteFiles, keepFiles } from '../../keepFiles';
import { SourceImage } from '../../SourceImage';
import { picturesOf, type StaticValue, shownPicture } from './staticValue';

type Slot = 'light' | 'dark';
/** A slot of the picture being added: an address, or a file picked but not yet kept. */
type DraftSlot = { url: string } | { pending: File };
type Draft = Partial<Record<Slot, DraftSlot>>;

/** One slot of the picture being added: an address (kept as soon as it is a web address, so Add works on the first click) or a file. */
function DraftSlotForm({
  slot,
  value,
  onChange,
  language,
  t,
}: {
  slot: Slot;
  value: DraftSlot | undefined;
  onChange: (next: DraftSlot | undefined) => void;
  language: Language;
  t: EngineWords;
}) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);

  function commit() {
    const address = text.trim();
    if (address === '') {
      setInvalid(false);
      if (value && 'url' in value) onChange(undefined);
    } else if (isWebAddress(address)) {
      setInvalid(false);
      onChange({ url: address });
    } else {
      setInvalid(true);
    }
  }

  return (
    <Card padding="sm" className="flex flex-col gap-3" data-testid={`picture-${slot}`}>
      <div className="flex flex-col gap-0.5">
        <Text size="sm" weight="semibold">
          {t(slot === 'light' ? 'lightDefault' : 'darkOptional')}
        </Text>
        <Text size="xs" tone="muted">
          {t(slot === 'light' ? 'lightHint' : 'darkHint')}
        </Text>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
        <Field>
          <FieldLabel>{t('address')}</FieldLabel>
          <Input
            placeholder={t('addressHint')}
            dir="ltr"
            value={text}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setText(event.target.value);
              setInvalid(false);
              const typed = event.target.value.trim();
              if (isWebAddress(typed)) onChange({ url: typed });
              else if (value && 'url' in value) onChange(undefined);
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              commit();
            }}
          />
          {invalid && <FieldError>{t('addressInvalid')}</FieldError>}
        </Field>
        <Field>
          <FieldLabel>{t('pickFile')}</FieldLabel>
          <FileInput
            accept="image/*"
            locale={language}
            aria-label={`${t(slot)}: ${t('pickFile')}`}
            clearAfterPick
            onFiles={(files) => {
              const file = files[0];
              if (file) onChange({ pending: file });
            }}
          />
        </Field>
      </div>
      {value && 'pending' in value && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <Text size="xs">{t('pickedFile', { name: value.pending.name })}</Text>
            <Text size="xs" tone="muted">
              {t('fileKept')}
            </Text>
          </div>
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => onChange(undefined)}>
            {t('removeFile')}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** The add form (a light and an optional dark slot), then the visitor's pictures: a click shows one, Remove deletes its files. */
export function StaticSettings({ value, onChange, t, language }: BackgroundSettingsProps<StaticValue>) {
  const pictures = picturesOf(value);
  const shown = shownPicture(value);
  const [draft, setDraft] = useState<Draft>({});
  const [formKey, setFormKey] = useState(0);
  const [failed, setFailed] = useState(false);
  const number = (picture: BackgroundPicture) => t('pictureN', { n: String(pictures.indexOf(picture) + 1) });

  function setSlot(slot: Slot, next: DraftSlot | undefined) {
    // From the latest draft, so picking light and then dark quickly keeps both.
    setDraft((latest) => {
      const slots = { ...latest };
      if (next) slots[slot] = next;
      else delete slots[slot];
      return slots;
    });
  }

  async function add() {
    const slots = (['light', 'dark'] as const).filter((slot) => draft[slot] !== undefined);
    if (slots.length === 0) return;
    const pending = slots.flatMap((slot) => {
      const slotValue = draft[slot];
      return slotValue && 'pending' in slotValue ? [slotValue.pending] : [];
    });
    const kept = await keepFiles(pending, (ids) => {
      const picture: BackgroundPicture = { id: crypto.randomUUID() };
      for (const slot of slots) {
        const slotValue = draft[slot];
        if (!slotValue) continue;
        picture[slot] = 'url' in slotValue ? { url: slotValue.url } : { file: ids.shift() as string };
      }
      return onChange({ current: picture.id, pictures: [...pictures, picture] });
    });
    setFailed(!kept);
    if (kept) {
      setDraft({});
      setFormKey((key) => key + 1);
    }
  }

  function remove(picture: BackgroundPicture) {
    const rest = pictures.filter((item) => item.id !== picture.id);
    const next: StaticValue = { pictures: rest };
    const current = value?.current === picture.id ? rest[0]?.id : value?.current;
    if (current !== undefined) next.current = current;
    // A file another picture still points at stays.
    const inUse = new Set(rest.flatMap(filesOf));
    if (onChange(next)) deleteFiles(filesOf(picture).filter((id) => !inUse.has(id)));
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        {!shown && (
          <Text size="sm" tone="muted" data-testid="nothing-added">
            {t('nothingAdded')}
          </Text>
        )}
        <div className="flex flex-col gap-0.5">
          <Text weight="semibold">{t('addPicture')}</Text>
          <Text size="sm" tone="muted">
            {t('oneForBoth')}
          </Text>
        </div>
        <div key={formKey} className="flex flex-col gap-3">
          {(['light', 'dark'] as const).map((slot) => (
            <DraftSlotForm key={slot} slot={slot} value={draft[slot]} onChange={(next) => setSlot(slot, next)} language={language} t={t} />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {failed && (
            <Text size="xs" tone="error" role="alert">
              {t('saveFailed')}
            </Text>
          )}
          <Button disabled={!draft.light && !draft.dark} onClick={() => void add()}>
            {t('add')}
          </Button>
        </div>
      </section>
      {shown && (
        <>
          <Separator />
          <section className="flex flex-col gap-3">
            <Text weight="semibold">{t('yourPictures')}</Text>
            <fieldset aria-label={t('yourPictures')} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {pictures.map((picture) => (
                <ChoiceTile
                  key={picture.id}
                  testId={`picture-${picture.id}`}
                  name={number(picture)}
                  selected={picture.id === shown.id}
                  onSelect={() => onChange({ ...value, pictures, current: picture.id })}
                >
                  <SourceImage source={picture.light ?? picture.dark} />
                </ChoiceTile>
              ))}
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text size="sm">{number(shown)}</Text>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(shown)}>
                {t('remove')}
              </Button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
