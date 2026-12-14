import { NavLink } from '@pi-aggregator/design/components';
import { useSuspenseQuery } from '@tanstack/react-query';
import { meQueryOptions } from '../queries';

/** "account | admin" above the settings pages; members only have the first. */
export function SettingsTabs({ active }: { active: 'account' | 'admin' }) {
  const me = useSuspenseQuery(meQueryOptions).data;
  if (me.role !== 'admin') {
    return null;
  }
  return (
    <nav className="flex flex-row gap-4">
      {(['account', 'admin'] as const).map((tab) => (
        <NavLink
          key={tab}
          to={tab === 'account' ? '/settings' : '/settings/admin'}
          kind="none"
          navigated={tab === active}
          className={tab === active ? 'font-bold' : 'text-muted hover:text-fg'}
        >
          {tab}
        </NavLink>
      ))}
    </nav>
  );
}
