import type { NavItem } from '@pi-aggregator/design/layouts';
import { MessagesSquare, Server, Settings } from 'lucide-react';

export const navs: NavItem[] = [
  {
    name: 'sessions',
    to: '/',
    Icon: MessagesSquare,
    match: (path) => path.startsWith('/s/'),
  },
  { name: 'hosts', to: '/hosts', Icon: Server },
  { name: 'settings', to: '/settings', Icon: Settings },
];
