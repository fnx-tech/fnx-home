import { Heading, SCREEN_SIZES, Separator, Sheet, SheetContent, SheetHeader, SheetTitle, useDeviceCapabilities } from '@fenix/ui';
import { Fragment, type ReactNode } from 'react';

export interface SettingsSheetLabels {
  title: string;
  language: string;
  background?: string;
  style?: string;
  brand?: string;
  mode: string;
  layout?: string;
  /** Heading of the backup section; the section is drawn only when this and `backup` are both given. */
  backup?: string;
  /** Headings of the set-as-homepage and first-visit sections; each is drawn only when its heading and its part are both given. */
  setHome?: string;
  welcome?: string;
  /** Heading of the usage-counting section; drawn only when this and `usage` are both given. */
  usage?: string;
  /** Heading of the About section; drawn only when this and `about` are both given. */
  about?: string;
  close: string;
}

export interface SettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: SettingsSheetLabels;
  direction?: 'ltr' | 'rtl';
  /** The sections, drawn in this order; each part is built elsewhere, so the sheet imports none of them. */
  language: ReactNode;
  background?: ReactNode;
  style?: ReactNode;
  brand?: ReactNode;
  mode: ReactNode;
  layout?: ReactNode;
  backup?: ReactNode;
  setHome?: ReactNode;
  welcome?: ReactNode;
  usage?: ReactNode;
  about?: ReactNode;
}

/** The settings panel: a side sheet on a laptop, a bottom sheet on a phone. Fenix's `right` is the inline end, so it flips in Arabic by itself. */
export function SettingsSheet({ open, onOpenChange, labels, direction = 'ltr', ...sections }: SettingsSheetProps) {
  const { screenWidth } = useDeviceCapabilities();
  const side = screenWidth >= SCREEN_SIZES.compact ? 'right' : 'bottom';
  const rows: readonly { id: string; heading: string; body: ReactNode }[] = [
    { id: 'language', heading: labels.language, body: <div className="flex justify-start">{sections.language}</div> },
    ...(labels.background !== undefined && sections.background
      ? [{ id: 'background', heading: labels.background, body: sections.background }]
      : []),
    ...(labels.style !== undefined && sections.style ? [{ id: 'style', heading: labels.style, body: sections.style }] : []),
    ...(labels.brand !== undefined && sections.brand ? [{ id: 'brand', heading: labels.brand, body: sections.brand }] : []),
    { id: 'mode', heading: labels.mode, body: sections.mode },
    ...(labels.layout !== undefined && sections.layout ? [{ id: 'layout', heading: labels.layout, body: sections.layout }] : []),
    ...(labels.backup !== undefined && sections.backup ? [{ id: 'backup', heading: labels.backup, body: sections.backup }] : []),
    ...(labels.setHome !== undefined && sections.setHome ? [{ id: 'set-home', heading: labels.setHome, body: sections.setHome }] : []),
    ...(labels.welcome !== undefined && sections.welcome ? [{ id: 'welcome', heading: labels.welcome, body: sections.welcome }] : []),
    ...(labels.usage !== undefined && sections.usage ? [{ id: 'usage', heading: labels.usage, body: sections.usage }] : []),
    ...(labels.about !== undefined && sections.about ? [{ id: 'about', heading: labels.about, body: sections.about }] : []),
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* The sheet is portalled out of the page, so it does not inherit the page's foreground. */}
      <SheetContent side={side} dir={direction} closeLabel={labels.close} aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>{labels.title}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-4">
          {rows.map((row, index) => (
            <Fragment key={row.id}>
              {index > 0 && <Separator />}
              <section className="flex flex-col gap-2">
                <Heading as="h3" size="group">
                  {row.heading}
                </Heading>
                {row.body}
              </section>
            </Fragment>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
