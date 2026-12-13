import { useState } from 'react';
import { cn } from '../utils';
import { Header, type HeaderProps } from './Header';
import { SideNav, type SideNavProps } from './SideNav';

interface RootLayoutProps {
  children: React.ReactNode;

  header: HeaderProps;
  nav?: SideNavProps;
}

export function RootLayout({ children, header, nav }: RootLayoutProps) {
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="isolate w-full">
      <Header
        {...header}
        menuOpen={nav && navOpen}
        onMenuClick={nav && (() => setNavOpen(!navOpen))}
      />

      <div
        className={cn(
          'w-full min-h-dvh pt-(--header-height)',
          nav &&
            'lg:grid lg:grid-rows-1 lg:grid-cols-[var(--sidebar-width)_auto]',
        )}
      >
        {nav && (
          <SideNav {...nav} open={navOpen} onClose={() => setNavOpen(false)} />
        )}

        {children}
      </div>
    </div>
  );
}
