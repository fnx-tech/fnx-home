import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
} from '@fenix/ui';
import { Component, type ComponentType, Fragment, lazy, type ReactNode } from 'react';
import { directionOf, type Language } from '../language/languages';
import { wordFor } from '../language/words';
import { missingFileUrl, reloadForMissingFile } from './reloadOnce';

type Load<P extends object> = () => Promise<ComponentType<P>>;

/**
 * A screen fetched when first drawn. A `lazy` that has rejected stays rejected, so a failed load swaps in a fresh one: the next
 * mount (a boundary's Retry) asks for the file again. A file a release deleted reloads the page, as for a card's chunk.
 */
export function lazyScreen<P extends object>(load: Load<P>): ComponentType<P> {
  const make = (): ReturnType<typeof lazy<ComponentType<P>>> =>
    lazy(async () => {
      try {
        return { default: await load() };
      } catch (error) {
        Current = make();
        void reloadForMissingFile(missingFileUrl(error));
        throw error;
      }
    });
  let Current = make();
  return (props: P) => <Current {...(props as P & object)} />;
}

interface LoadBoundaryProps {
  language: Language;
  /** Set for a sheet or dialog that is opened and closed: the failure shows in a dialog with Close, and only while `open`. Left out, it shows in place. */
  onClose?: () => void;
  /** Whether the sheet or dialog is open; read only with `onClose`. */
  open?: boolean;
  /** The last boundary of the app: the button reloads the page instead of drawing the children again. */
  reload?: boolean;
  children: ReactNode;
}

interface LoadBoundaryState {
  failed: boolean;
  /** Changes on Retry so the children mount afresh and a lazy screen asks for its file again. */
  attempt: number;
}

/** Holds the failure of a lazy screen, or of anything below, where it happened: a message with Retry, and the rest of the page stays. */
export class LoadBoundary extends Component<LoadBoundaryProps, LoadBoundaryState> {
  state: LoadBoundaryState = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<LoadBoundaryState> {
    return { failed: true };
  }

  retry = () => {
    if (this.props.reload) window.location.reload();
    else this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));
  };

  render() {
    const { language, onClose, open = true, children } = this.props;
    if (!this.state.failed) return <Fragment key={this.state.attempt}>{children}</Fragment>;
    const message = wordFor(language, 'load.failed');
    const retryLabel = wordFor(language, this.props.reload ? 'load.try-again' : 'widget.retry');
    if (onClose) {
      if (!open) return null;
      return (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) onClose();
          }}
        >
          <DialogContent size="md" locale={language} dir={directionOf(language)} hideCloseButton>
            <DialogHeader>
              <DialogTitle>{message}</DialogTitle>
              <DialogDescription className="sr-only">{message}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                {wordFor(language, 'settings.close')}
              </Button>
              <Button onClick={this.retry}>{retryLabel}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      );
    }
    return (
      <Empty role="alert" className="h-full">
        <EmptyHeader>
          <EmptyTitle>{message}</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button size="sm" variant="outline" onClick={this.retry}>
            {retryLabel}
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
}
