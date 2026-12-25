import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
} from '@fenix/ui';
import { useId, useState } from 'react';
import { directionOf, type Language } from '../../platform/language/languages';
import type { PrivateDeps } from '../../platform/widgets/privateWidget';
import { PrivateProblemAlert } from './PrivateProblemAlert';
import { PrivateReview } from './PrivateReview';
import type { KeptPrivate } from './storeTab';
import { usePrivateAdd } from './usePrivateAdd';
import { galleryWords } from './words';

export interface AddFromLinkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: Language;
  /** The visitor read the review and pressed Add; the file is already kept. */
  onKept: (kept: KeptPrivate) => void;
  deps?: PrivateDeps;
}

/** Type the address of a widget file, read who made it and what it contacts, then add it. Nothing is added without the review. */
export function AddFromLinkDialog({ open, onOpenChange, language, onKept, deps }: AddFromLinkDialogProps) {
  const w = galleryWords(language);
  const addressId = useId();
  const [address, setAddress] = useState('');
  const add = usePrivateAdd({
    deps,
    onConfirm: (kept) => {
      onKept(kept);
      setAddress('');
      onOpenChange(false);
    },
  });
  const busy = add.phase.step === 'busy';
  const close = () => {
    void add.discard();
    setAddress('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent size="md" locale={language} dir={directionOf(language)} closeLabel={w('gallery.cancel')}>
        <DialogHeader>
          <DialogTitle>{w('store.link.title')}</DialogTitle>
          <DialogDescription>{w('store.link.lead')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-4">
            {add.phase.step === 'review' ? (
              <PrivateReview info={add.phase.kept.info} language={language} w={w} />
            ) : (
              <>
                <Alert tone="warning">
                  <AlertTitle>{w('store.warn.title')}</AlertTitle>
                  <AlertDescription>{w('store.warn.lead')}</AlertDescription>
                </Alert>
                <Field>
                  <FieldLabel htmlFor={addressId}>{w('store.link.label')}</FieldLabel>
                  <Input
                    id={addressId}
                    type="url"
                    dir="ltr"
                    inputMode="url"
                    placeholder={w('store.link.placeholder')}
                    value={address}
                    disabled={busy}
                    onChange={(event) => setAddress(event.target.value)}
                  />
                </Field>
              </>
            )}
            {add.problem && <PrivateProblemAlert problem={add.problem} language={language} w={w} />}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {w('gallery.cancel')}
          </Button>
          {add.phase.step === 'review' ? (
            <Button onClick={add.confirm}>{w('gallery.add')}</Button>
          ) : (
            <Button disabled={busy || address.trim() === ''} onClick={() => void add.readLink(address)}>
              {busy ? w('store.reading') : w('store.link.read')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
