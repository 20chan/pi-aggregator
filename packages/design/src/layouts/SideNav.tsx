import { useLocation } from '@tanstack/react-router';
import { type ReactNode, useEffect } from 'react';
import { NavLink, type NavLinkTo } from '../components';
import { cn } from '../utils';

export type NavItem = {
  name: string;
  to?: NavLinkTo;
  /** Extra paths that count as this item, e.g. detail pages under a list. */
  match?: (pathname: string) => boolean;
  items?: NavItem[];
};

export interface SideNavProps {
  items: NavItem[];
  /** Below lg the nav is a drawer toggled by the header button. */
  open?: boolean;
  onClose?: () => void;
  /** Pinned to the bottom, e.g. the signed-in account. */
  footer?: ReactNode;
}

export function SideNav({ items, open, onClose, footer }: SideNavProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          className="lg:hidden fixed inset-x-0 bottom-0 top-(--header-height) z-80 bg-fg/30 cursor-default"
          onClick={onClose}
        />
      )}
      <nav
        className={cn(
          'relative col-start-1 row-span-full row-start-1 min-h-full',
          open
            ? 'max-lg:fixed max-lg:left-0 max-lg:bottom-0 max-lg:top-(--header-height) max-lg:w-[min(18rem,85vw)] max-lg:z-90 max-lg:bg-bg'
            : 'max-lg:hidden',
        )}
      >
        <div className="absolute inset-0">
          <div
            className="sticky top-(--header-height) bottom-0 left-0 w-full border-r border-muted
            h-full max-h-[calc(100dvh-var(--header-height))] overflow-y-auto py-(--layout-padding)
            flex flex-col"
          >
            <div>
              {items.map((item) => (
                <NavItemElement
                  key={`nav-${item.name}-${item.to}`}
                  item={item}
                  pathname={pathname}
                  onClose={onClose}
                />
              ))}
            </div>
            {footer && (
              <div className="mt-auto pt-2 mx-(--layout-padding) border-t border-muted">
                {footer}
              </div>
            )}
          </div>
        </div>
      </nav>
    </>
  );
}

function NavItemElement({
  item,
  pathname,
  depth = 0,
  onClose,
}: {
  item: NavItem;
  pathname: string;
  depth?: number;
  onClose?: () => void;
}) {
  const items = item.items ?? [];
  const children = items.length > 0 && (
    <div className="pl-3">
      {items.map((child) => (
        <NavItemElement
          key={`nav-${child.name}-${child.to}`}
          item={child}
          pathname={pathname}
          depth={depth + 1}
          onClose={onClose}
        />
      ))}
    </div>
  );
  const row = 'block px-(--layout-padding) py-0.5 truncate';

  if (item.to === undefined) {
    return (
      <>
        <div
          className={cn(
            row,
            'text-muted',
            depth === 0 && items.length > 0 && 'text-fg font-bold',
          )}
        >
          {item.name}
        </div>
        {children}
      </>
    );
  }

  const navigated = pathname === item.to || Boolean(item.match?.(pathname));
  return (
    <>
      <NavLink
        to={item.to}
        kind="none"
        navigated={navigated}
        aria-current={navigated ? 'page' : undefined}
        onClick={onClose}
        className={cn(
          row,
          navigated ? 'text-fg font-bold' : 'text-muted hover:text-fg',
        )}
      >
        {item.name}
      </NavLink>
      {children}
    </>
  );
}
