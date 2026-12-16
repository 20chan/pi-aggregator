import { ListFilter } from 'lucide-react';
import {
  isActive,
  RANGES,
  type Range,
  type SessionQuery,
} from '#/lib/sessionFilters';
import { buttonClass, inputClass } from '../ui';

export interface FilterBarProps {
  query: SessionQuery;
  onChange: (query: SessionQuery) => void;
  filtersOpen: boolean;
  onToggleFilters: () => void;
}

export function FilterBar({
  query,
  onChange,
  filtersOpen,
  onToggleFilters,
}: FilterBarProps) {
  const active = new Set(query.filters.filter(isActive).map((f) => f.column))
    .size;
  return (
    <div className="flex flex-row flex-wrap items-center gap-1 mb-(--layout-gap)">
      <button
        type="button"
        className={`${buttonClass} flex flex-row items-center gap-1 ${filtersOpen ? 'bg-fg text-bg' : ''}`}
        aria-expanded={filtersOpen}
        onClick={onToggleFilters}
      >
        <ListFilter size={14} />
        filters
        {active > 0 && (
          <span
            className={`px-1 text-xs ${filtersOpen ? 'bg-bg text-fg' : 'bg-fg text-bg'}`}
          >
            {active}
          </span>
        )}
      </button>
      <input
        // The top bar's search does this from lg.
        className={`${inputClass} flex-1 min-w-40 lg:hidden`}
        type="search"
        placeholder="search title, directory, host, id"
        value={query.q}
        onChange={(e) => onChange({ ...query, q: e.target.value })}
        aria-label="search sessions"
      />
      <select
        className={inputClass}
        value={query.range}
        aria-label="time range"
        onChange={(e) => onChange({ ...query, range: e.target.value as Range })}
      >
        {Object.entries(RANGES).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
