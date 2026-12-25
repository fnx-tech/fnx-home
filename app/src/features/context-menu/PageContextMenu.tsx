import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@fenix/ui';
import { type MouseEvent, type ReactNode, useState } from 'react';
import type { CardMenuItem } from '../../platform/cards/types';
import { directionOf } from '../../platform/language/languages';
import { type MenuTarget, menuItems, NO_TARGET, type PageActions } from './items';

interface PageContextMenuProps {
  /** The classes of the page's root element, which this component draws. */
  className?: string;
  children: ReactNode;
  actions: PageActions;
}

/** True where the browser's own menu is needed: text fields (copy, paste, spelling) and anything editable. */
const isEditable = (element: Element): boolean =>
  element.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;

const hasSelection = (): boolean => (window.getSelection()?.toString().trim() ?? '') !== '';

function targetOf(element: Element): MenuTarget {
  const link = element.closest('a[href]');
  const card = element.closest('[data-card-id]');
  return {
    ...(card ? { cardId: card.getAttribute('data-card-id') ?? undefined } : {}),
    ...(link ? { href: link.getAttribute('href') ?? undefined, url: (link as HTMLAnchorElement).href } : {}),
  };
}

const sameTarget = (a: MenuTarget, b: MenuTarget) => a.cardId === b.cardId && a.href === b.href && a.url === b.url;

function Rows({ items }: { items: readonly CardMenuItem[] }) {
  return items.map((item) => {
    switch (item.type) {
      case 'separator':
        return <ContextMenuSeparator key={item.id} />;
      case 'item':
        return (
          <ContextMenuItem key={item.id} disabled={item.disabled} onSelect={item.onSelect}>
            {item.label}
          </ContextMenuItem>
        );
      case 'check':
        return (
          <ContextMenuCheckboxItem key={item.id} checked={item.checked} onCheckedChange={item.onSelect}>
            {item.label}
          </ContextMenuCheckboxItem>
        );
      case 'radio':
        return (
          <ContextMenuRadioGroup key={item.id} value={item.value} onValueChange={item.onSelect}>
            {item.label && <ContextMenuLabel>{item.label}</ContextMenuLabel>}
            {item.choices.map((choice) => (
              <ContextMenuRadioItem key={choice.value} value={choice.value}>
                {choice.label}
              </ContextMenuRadioItem>
            ))}
          </ContextMenuRadioGroup>
        );
      case 'sub':
        return (
          <ContextMenuSub key={item.id}>
            <ContextMenuSubTrigger>{item.label}</ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <Rows items={item.items} />
            </ContextMenuSubContent>
          </ContextMenuSub>
        );
      default:
        return null;
    }
  });
}

/**
 * The page's root element and the one right-click menu over it (Fenix ContextMenu). What is under the pointer picks the rows:
 * a link adds Open in new tab and Copy link, a widget its own menu, empty space the page's. The browser's own menu stays for
 * text fields, for selected text, for Shift + right click, and for overlays drawn outside the page (a sheet, a dialog).
 * The ContextMenu key and Shift + F10 open it at the focused element; a long press opens it on touch (Fenix does both).
 * While the layout is being edited the menu is off: the cards' move handles and resize grips get every press and long
 * press, so a held handle starts a move, never a menu.
 */
export function PageContextMenu({ className, children, actions }: PageContextMenuProps) {
  const [target, setTarget] = useState<MenuTarget>(NO_TARGET);
  const remember = (next: MenuTarget) => setTarget((current) => (sameTarget(current, next) ? current : next));
  const items = menuItems(target, actions);

  function onContextMenuCapture(event: MouseEvent<HTMLElement>) {
    const element = event.target instanceof Element ? event.target : null;
    // A mouse right click is button 2; the keyboard's ContextMenu key and Shift + F10 are not, so Shift there still opens ours.
    const nativeRequested = event.shiftKey && event.button === 2;
    const outside = !element || !event.currentTarget.contains(element);
    if (outside || nativeRequested || isEditable(element) || hasSelection()) {
      // stopping here keeps the event from reaching the menu's trigger; the browser's menu is not prevented
      event.stopPropagation();
      return;
    }
    remember(targetOf(element));
  }

  return (
    <ContextMenu dir={directionOf(actions.language)}>
      <ContextMenuTrigger asChild disabled={actions.editing}>
        <div
          className={className}
          onContextMenuCapture={onContextMenuCapture}
          onPointerDownCapture={(event) => {
            // a long press has no contextmenu event of its own, so the spot is noted when the finger lands
            if (!actions.editing && event.pointerType !== 'mouse' && event.target instanceof Element) remember(targetOf(event.target));
          }}
        >
          {children}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <Rows items={items} />
      </ContextMenuContent>
    </ContextMenu>
  );
}
