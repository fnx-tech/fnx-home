import { Button, cn, copyToClipboard, Item, ItemContent, ItemDescription, ItemTitle, Skeleton, Text, TruncatedText } from '@fenix/ui';
import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import type { InternetView } from './internetView';

export interface InternetPartProps {
  view: InternetView;
  /** True while the first answer is on its way and there is no kept one. */
  isLoading: boolean;
  /** True in the gallery: the copy button stays out (a still picture does nothing). */
  preview: boolean;
  /** The page's direction, for the large size's scrolling list (its scrollbar sits on the end side). */
  direction?: 'ltr' | 'rtl';
}

/** The width of one character of the mono text at each size, rounded up, and of the copy button with its gap. */
const SMALLEST_STEP = { size: 'xs', px: 7.5 } as const;
const LARGEST_STEP = { size: 'lg', px: 11 } as const;
const DIGIT_STEPS = [LARGEST_STEP, { size: 'sm', px: 9 }, SMALLEST_STEP] as const;
const COPY_PX = 28;

/**
 * The address, large, read left to right (an IPv6 address is full of colons), with a button that copies it. An address too
 * long for its line steps down in size, then drops the button; one that still does not fit is cut with "..." and shown whole
 * in a tooltip. In a narrow box (measured by a container ancestor) the button goes at once.
 */
export function IpLine({ view, isLoading, preview }: InternetPartProps) {
  const [isCopied, setIsCopied] = useState(false);
  const line = useBoxSize();
  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [isCopied]);

  if (view.ip === undefined) {
    return isLoading ? (
      <Skeleton shape="line" className="h-6 w-32" />
    ) : (
      <Text size="sm" weight="medium">
        {view.words.none}
      </Text>
    );
  }
  const ip = view.ip;
  const widest = (copyPx: number) => DIGIT_STEPS.find((candidate) => ip.length * candidate.px + copyPx <= line.width);
  const withCopy = line.width > 0 ? widest(COPY_PX) : LARGEST_STEP;
  const withoutCopy = withCopy ?? widest(0);
  const step = withoutCopy ?? SMALLEST_STEP;
  const dropsCopy = withCopy === undefined;
  const label = isCopied ? view.words.copied : view.words.copy;
  return (
    <div ref={line.ref} className="flex min-w-0 items-center gap-1">
      <TruncatedText size={step.size} weight="bold" font="mono" numeric dir="ltr" aria-label={`${view.words.ip}: ${view.ip}`}>
        {view.ip}
      </TruncatedText>
      {!preview && !dropsCopy && (
        <Button
          variant="ghost"
          size="xs"
          shape="square"
          className="[@container(max-width:7rem)]:hidden"
          aria-label={label}
          tooltip={label}
          onClick={() => {
            void copyToClipboard(ip).then((done) => setIsCopied(done));
          }}
        >
          {isCopied ? <Check /> : <Copy />}
        </Button>
      )}
    </div>
  );
}

/** One fact as a compact row: the name at the start, the value at the end, cut with "..." when the row is too narrow. */
export function FactRow({
  label,
  value,
  className,
  hidden,
}: {
  label: string;
  value: string | undefined;
  className?: string;
  hidden?: boolean;
}) {
  if (value === undefined || value === '') return null;
  return (
    <Item size="sm" className={cn('gap-1 px-0 py-0.5', className)} hidden={hidden}>
      <ItemContent className="min-w-0 flex-row items-baseline justify-between gap-2">
        <ItemDescription className="shrink-0">{label}</ItemDescription>
        {/* The title is a flex box, which never draws an ellipsis; the text inside it does. */}
        <ItemTitle className="min-w-0" dir="auto">
          <span className="min-w-0 truncate">{value}</span>
        </ItemTitle>
      </ItemContent>
    </Item>
  );
}

/** The country and city as one value: "Iraq · Baghdad". */
export function placeOf(view: InternetView): string | undefined {
  const parts = [view.country, view.city].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/** The line under the facts: when the address was fetched, or that it could not be (the last address is still shown). */
export function InternetStatus({ view, className }: { view: InternetView; className?: string }) {
  const warning = view.status.failed;
  const text = warning ?? view.status.updated;
  if (!text) return null;
  return (
    <Text size="xs" weight="normal" tone={warning ? 'warning' : undefined} role="status" className={cn('truncate', className)}>
      {text}
    </Text>
  );
}
