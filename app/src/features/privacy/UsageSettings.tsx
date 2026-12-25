import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Field, Label, Switch, Text } from '@fenix/ui';
import { useId } from 'react';
import type { Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useUsage } from '../../platform/usage/useUsage';
import { privacyWords } from './words';

export interface UsageSettingsProps {
  language: Language;
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
}

/** The settings section for usage counting: the switch and a line saying what is counted. */
export function UsageSettings({ language, store }: UsageSettingsProps) {
  const w = privacyWords(language);
  const switchId = useId();
  const { enabled, setEnabled } = useUsage(store);

  return (
    <div className="flex flex-col gap-3">
      <Field orientation="horizontal">
        <Switch id={switchId} checked={enabled} onCheckedChange={setEnabled} />
        <Label htmlFor={switchId}>{w('usage.switch')}</Label>
      </Field>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="link" className="self-start">
            {w('usage.what.title')}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Text tone="muted">{w('usage.what.body')}</Text>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
