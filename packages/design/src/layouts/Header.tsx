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
      <div className="h-full flex items-center border-b border-fg">
        {onMenuClick && (
          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={onMenuClick}
            className="lg:hidden mr-2 cursor-pointer"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        )}
        <NavLink to="/" className="text-2xl font-bold">
          {Icon && <Icon size={28} className="inline-block mr-2" />}
          {title}
        </NavLink>
      </div>
    </header>
  );
}
