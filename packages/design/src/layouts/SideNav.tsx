import { useLocation } from '@tanstack/react-router';
import { NavLink, type NavLinkTo } from '../components';
import { cn } from '../utils';

export type NavItem = {
  name: string;
  to?: NavLinkTo;
  items?: NavItem[];
};

export interface SideNavProps {
  items: NavItem[];
  /** Mobile only: below lg the nav is an overlay toggled by the header button. */
  open?: boolean;
  onClose?: () => void;
}

export function SideNav({ items, open, onClose }: SideNavProps) {
  const { pathname } = useLocation();

  return (
    <nav
      className={cn(
        'relative col-start-1 row-span-full row-start-1 min-h-full',
        open
          ? 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:top-(--header-height) max-lg:z-90 max-lg:bg-bg'
          : 'max-lg:hidden',
      )}
    >
      <div className="absolute inset-0">
        <div
          className="sticky top-(--header-height) bottom-0 left-0 w-full border-r border-muted h-content-screen
          h-full max-h-[calc(100dvh-var(--header-height))] overflow-y-auto p-(--layout-padding)"
        >
          {items.map((item, _index) => (
            <NavItemElement
              key={`nav-${item.name}-${item.to}`}
              item={item}
              pathname={pathname}
              onClose={onClose}
            />
          ))}
        </div>
      </div>
    </nav>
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
  if (!('name' in item)) {
    return <div className="block my-(--layout-padding)"></div>;
  }

  const items = item.items ?? [];
  const itemsElement = items.length > 0 && (
    <div className="pl-(--layout-gap)">
      {items.map((item, _index) => (
        <NavItemElement
          key={`nav-${item.name}-${item.to}`}
          item={item}
          pathname={pathname}
          depth={depth + 1}
          onClose={onClose}
        />
      ))}
    </div>
  );

  const isHeader = items.length > 0 && item.to === undefined && depth === 0;
  if (item.to === undefined) {
    return (
      <>
        <div
          className={cn(
            'block text-muted',
            isHeader && 'text-fg font-bold mt-(--layout-gap)',
          )}
        >
          {item.name}
        </div>
        {itemsElement}
      </>
    );
  }

  const navigated = pathname === item.to;

  return (
    <>
      <NavLink
        to={item.to}
        navigated={navigated}
        onClick={onClose}
        className={cn(
          'block text-muted',
          navigated && 'text-fg',
          isHeader && 'text-fg font-bold mt-(--layout-gap)',
        )}
      >
        {item.name}
      </NavLink>
      {itemsElement}
    </>
  );
}
