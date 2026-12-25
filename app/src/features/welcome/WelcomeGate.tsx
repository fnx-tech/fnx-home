import { Suspense, useEffect, useState } from 'react';
import { LoadBoundary, lazyScreen } from '../../platform/cards/LoadBoundary';
import { useWelcomeDone } from './useWelcomeDone';
import type { WelcomeFlowProps } from './WelcomeFlow';
import { welcomeWords } from './words';

// The step is needed only until it has been finished or dismissed for good, so a returning visitor never loads it.
const WelcomeFlow = lazyScreen(() => import('./WelcomeFlow').then((m) => m.WelcomeFlow));

export interface WelcomeGateProps extends WelcomeFlowProps {
  /** Called with whether the step is showing, on mount and on every change; the page uses it to keep the page behind the step out of reach. */
  onOpenChange?: (open: boolean) => void;
}

/** Shows the first-visit step while `welcome.done` is not kept and the visitor has not chosen "Later" in this page view. Mount it once in the page. */
export function WelcomeGate({ onOpenChange, ...props }: WelcomeGateProps) {
  const { done } = useWelcomeDone(props.store);
  const [later, setLater] = useState(false);
  const open = !done && !later;
  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);
  if (!open) return null;
  return (
    // The page's own h1 is out of reach while the step shows, so this one stands in until the step's heading replaces it.
    <LoadBoundary language={props.language} onClose={() => setLater(true)}>
      <Suspense fallback={<h1 className="sr-only">{welcomeWords(props.language)('welcome.site')}</h1>}>
        <WelcomeFlow {...props} onLater={() => setLater(true)} />
      </Suspense>
    </LoadBoundary>
  );
}
