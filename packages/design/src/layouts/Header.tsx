import { type LucideIcon, Menu, X } from 'lucide-react';
import type React from 'react';
import { NavLink } from '../components';

export interface HeaderProps {
  Icon?: LucideIcon;
  title: React.ReactNode;
  menuOpen?: boolean;
  onMenuClick?: () => void;
}

export function Header(props: HeaderProps) {
  const { Icon, title, menuOpen, onMenuClick } = props;

  return (
    <header className="px-(--layout-padding) w-full fixed top-0 z-100 h-(--header-height) bg-bg">
      <div className="h-full flex items-center gap-1.5 border-b border-fg">
        {onMenuClick && (
          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={onMenuClick}
            className="lg:hidden -ml-1.5 size-9 flex items-center justify-center cursor-pointer"
          >
            {menuOpen ? (
              <X className="size-5.5" />
            ) : (
              <Menu className="size-5.5" />
            )}
          </button>
        )}
        <NavLink to="/" kind="none" className="flex items-center gap-2 min-w-0">
          {Icon && <Icon className="size-5.5 lg:size-6 shrink-0" />}
          <span className="text-xl lg:text-2xl font-bold leading-none truncate">
            {title}
          </span>
        </NavLink>
      </div>
    </header>
  );
}
