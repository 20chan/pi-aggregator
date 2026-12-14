import type { NavItem } from '@pi-aggregator/design/layouts';

export const navs: NavItem[] = [
  { name: 'sessions', to: '/', match: (path) => path.startsWith('/s/') },
  { name: 'hosts', to: '/hosts' },
  {
    name: 'settings',
    to: '/settings',
    match: (path) => path.startsWith('/settings'),
  },
];
