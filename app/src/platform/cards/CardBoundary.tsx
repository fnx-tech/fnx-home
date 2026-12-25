import { Button, Empty, EmptyContent, EmptyHeader, EmptyTitle } from '@fenix/ui';
import { Component, type ReactNode } from 'react';

interface CardBoundaryProps {
  /** The words of the failed state, already in the visitor's language. */
  message: string;
  retryLabel: string;
  /** What the card is drawn from (its options, language, surface); a failure is cleared when it changes. Left out, only Retry clears it. */
  resetKey?: string;
  children: ReactNode;
}

interface CardBoundaryState {
  failed: boolean;
  /** Changes on Retry so the children mount afresh (and a card that failed to load asks for its chunk again). */
  attempt: number;
  /** The `resetKey` the state was last matched with. */
  seenKey: string | undefined;
}

/**
 * Holds one card's failure inside that card (UI-K4c): a card that throws, or a lazy chunk that did not load, shows a small
 * message with Retry in its place while the rest of the page stays. Retry remounts the card.
 */
export class CardBoundary extends Component<CardBoundaryProps, CardBoundaryState> {
  state: CardBoundaryState = { failed: false, attempt: 0, seenKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<CardBoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: CardBoundaryProps, state: CardBoundaryState): Partial<CardBoundaryState> | null {
    if (props.resetKey === state.seenKey) return null;
    return { seenKey: props.resetKey, failed: false, attempt: state.attempt + 1 };
  }

  retry = () => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));

  render() {
    if (!this.state.failed)
      return (
        <div key={this.state.attempt} className="contents">
          {this.props.children}
        </div>
      );
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyTitle>{this.props.message}</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button size="sm" variant="outline" onClick={this.retry}>
            {this.props.retryLabel}
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
}
