import {
  copyToClipboard,
  Field,
  FieldLabel,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  TOUCH_TARGET,
} from '@fenix/ui';
import { Check, Copy } from 'lucide-react';
import { useId, useState } from 'react';
import { HOME_ADDRESS } from './browsers';
import type { PagesT } from './words';

/** The address every browser's steps paste, read-only, with a copy button that says when it has copied. */
export function AddressField({ t }: { t: PagesT }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  return (
    <Field>
      <FieldLabel htmlFor={id}>{t('pages.home.address')}</FieldLabel>
      <InputGroup>
        <InputGroupInput id={id} readOnly value={HOME_ADDRESS} dir="ltr" onFocus={(event) => event.target.select()} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="sm"
            className={TOUCH_TARGET}
            variant={copied ? 'ghost' : 'solid'}
            icon={copied ? Check : Copy}
            aria-live="polite"
            onClick={async () => setCopied(await copyToClipboard(HOME_ADDRESS))}
          >
            {/* On a phone the icon alone shows, so the whole address fits; the word stays for screen readers. */}
            <span className="max-sm:sr-only">{t(copied ? 'pages.home.copied' : 'pages.home.copy')}</span>
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
