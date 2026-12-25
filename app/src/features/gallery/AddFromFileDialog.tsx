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
  FileInput,
} from '@fenix/ui';
import { useId } from 'react';
import { directionOf, type Language } from '../../platform/language/languages';
import type { PrivateDeps } from '../../platform/widgets/privateWidget';
import { PrivateProblemAlert } from './PrivateProblemAlert';
import { PrivateReview } from './PrivateReview';
import type { KeptPrivate } from './storeTab';
import { usePrivateAdd } from './usePrivateAdd';
import { galleryWords } from './words';

export interface AddFromFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: Language;
  /** The visitor read the review and pressed Add; the file is already kept. */
  onKept: (kept: KeptPrivate) => void;
  /** Set when the screen is for one widget (a card whose file is gone): a file of another widget is refused. */
  expectedId?: string;
  deps?: PrivateDeps;
}

/** Pick a widget file, read who made it and what it contacts, then add it. Nothing is added without the review. */
export function AddFromFileDialog({ open, onOpenChange, language, onKept, expectedId, deps }: AddFromFileDialogProps) {
  const w = galleryWords(language);
  const fileId = useId();
  const add = usePrivateAdd({
    deps,
    expectedId,
    onConfirm: (kept) => {
      onKept(kept);
      onOpenChange(false);
    },
  });
  const reviewing = add.phase.step === 'review';
  const close = () => {
    void add.discard();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent size="md" locale={language} dir={directionOf(language)} closeLabel={w('gallery.cancel')}>
        <DialogHeader>
          <DialogTitle>{w('store.file.title')}</DialogTitle>
          <DialogDescription>{w('store.file.lead')}</DialogDescription>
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
                  <FieldLabel htmlFor={fileId}>{w('store.file.label')}</FieldLabel>
                  <FileInput
                    id={fileId}
                    accept=".js,text/javascript,application/javascript"
                    locale={language}
                    clearAfterPick
                    showNote={false}
                    disabled={add.phase.step === 'busy'}
                    onFiles={(files) => void add.readFile(files[0])}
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
          {reviewing && <Button onClick={add.confirm}>{w('gallery.add')}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
