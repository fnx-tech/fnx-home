import { Badge, Item, ItemContent, ItemDescription, ItemEnd, ItemGroup, ItemMedia, ItemTitle } from '@fenix/ui';
import { ImageIcon, LayoutGrid, type LucideIcon, Palette, Pencil, Settings, SlidersHorizontal } from 'lucide-react';
import type { WelcomeT, WelcomeWord } from './words';

interface Place {
  title: WelcomeWord;
  what: WelcomeWord;
  icon: LucideIcon;
  /** The button at the top of the page that opens it, drawn with the page's own icon for that button. */
  where: 'edit' | 'settings';
}

const PLACES: readonly Place[] = [
  { title: 'welcome.custom.cards', what: 'welcome.custom.cards.where', icon: LayoutGrid, where: 'edit' },
  { title: 'welcome.custom.layout', what: 'welcome.custom.layout.where', icon: SlidersHorizontal, where: 'settings' },
  { title: 'welcome.custom.style', what: 'welcome.custom.style.where', icon: Palette, where: 'settings' },
  { title: 'welcome.custom.background', what: 'welcome.custom.background.where', icon: ImageIcon, where: 'settings' },
];

const BUTTONS = {
  edit: { icon: Pencil, label: 'welcome.custom.edit' },
  settings: { icon: Settings, label: 'welcome.custom.settings' },
} as const satisfies Record<Place['where'], { icon: LucideIcon; label: WelcomeWord }>;

/** The four things a visitor changes, each with the button at the top of the page that opens it. */
export function WhereToChange({ t }: { t: WelcomeT }) {
  return (
    <ItemGroup className="gap-2">
      {PLACES.map(({ title, what, icon: Icon, where }) => {
        const button = BUTTONS[where];
        const ButtonIcon = button.icon;
        return (
          <Item key={title} role="listitem" variant="outline" size="sm">
            <ItemMedia variant="icon" tone="primary">
              <Icon aria-hidden />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{t(title)}</ItemTitle>
              {/* Not clamped: on a phone the badge leaves the line a third of the card, and two lines cut the sentence. */}
              <ItemDescription className="line-clamp-none">{t(what)}</ItemDescription>
            </ItemContent>
            <ItemEnd>
              <Badge tone="neutral" size="sm">
                <ButtonIcon aria-hidden />
                {t(button.label)}
              </Badge>
            </ItemEnd>
          </Item>
        );
      })}
    </ItemGroup>
  );
}
