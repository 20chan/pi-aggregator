import { ListFilter, X } from 'lucide-react';
import {
  FILTER_COLUMNS,
  type Filter,
  type FilterColumn,
  isActive,
  newFilter,
  OPERATORS,
  RANGES,
  type Range,
  type SessionQuery,
  STATUS_OPTIONS,
} from '#/lib/sessionFilters';
import { Popover } from '../Popover';
import { buttonClass, inputClass } from '../ui';

function ValueInput({
  filter,
  hosts,
  onChange,
}: {
  filter: Filter;
  hosts: string[];
  onChange: (value: string | string[]) => void;
}) {
  const type = FILTER_COLUMNS[filter.column].type;
  if (type === 'options') {
    const options = filter.column === 'host' ? hosts : STATUS_OPTIONS;
    const selected = filter.value as string[];
    return (
      <div className="flex flex-row flex-wrap gap-x-3 gap-y-1">
        {options.map((option) => (
          <label
            key={option}
            className="flex flex-row items-center gap-1 whitespace-nowrap"
          >
            <input
              type="checkbox"
              checked={selected.includes(option)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...selected, option]
                    : selected.filter((v) => v !== option),
                )
              }
            />
            {option}
          </label>
        ))}
      </div>
    );
  }
  return (
    <input
      className={`${inputClass} w-full`}
      type={
        type === 'datetime'
          ? 'datetime-local'
          : type === 'string'
            ? 'text'
            : 'number'
      }
      min={type === 'string' || type === 'datetime' ? undefined : 0}
      value={filter.value as string}
      onChange={(e) => onChange(e.target.value)}
      aria-label={`${FILTER_COLUMNS[filter.column].label} value`}
    />
  );
}

function FilterEditor({
  filters,
  hosts,
  onChange,
}: {
  filters: Filter[];
  hosts: string[];
  onChange: (filters: Filter[]) => void;
}) {
  const update = (index: number, filter: Filter) =>
    onChange(filters.map((f, i) => (i === index ? filter : f)));

  return (
    <div className="space-y-2 text-sm">
      {filters.length === 0 && (
        <div className="text-muted">No filters yet.</div>
      )}
      {filters.map((filter, index) => {
        const type = FILTER_COLUMNS[filter.column].type;
        return (
          <div
            key={index}
            className="flex flex-row flex-wrap items-start gap-1 border-b border-muted/30 pb-2"
          >
            <span className="w-10 shrink-0 text-muted pt-0.5">
              {index === 0 ? 'where' : 'and'}
            </span>
            <select
              className={inputClass}
              value={filter.column}
              aria-label="column"
              onChange={(e) =>
                update(index, newFilter(e.target.value as FilterColumn))
              }
            >
              {Object.entries(FILTER_COLUMNS).map(([id, column]) => (
                <option key={id} value={id}>
                  {column.label}
                </option>
              ))}
            </select>
            <select
              className={inputClass}
              value={filter.operator}
              aria-label="operator"
              onChange={(e) =>
                update(index, { ...filter, operator: e.target.value })
              }
            >
              {OPERATORS[type].map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
            <div className="flex-1 min-w-40">
              <ValueInput
                filter={filter}
                hosts={hosts}
                onChange={(value) => update(index, { ...filter, value })}
              />
            </div>
            <button
              type="button"
              aria-label="remove filter"
              className="p-0.5 cursor-pointer text-muted hover:text-red"
              onClick={() => onChange(filters.filter((_, i) => i !== index))}
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
      <div className="flex flex-row gap-1">
        <button
          type="button"
          className={buttonClass}
          onClick={() => onChange([...filters, newFilter('host')])}
        >
          + add filter
        </button>
        {filters.length > 0 && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => onChange([])}
          >
            clear all
          </button>
        )}
      </div>
    </div>
  );
}

export interface FilterBarProps {
  query: SessionQuery;
  hosts: string[];
  onChange: (query: SessionQuery) => void;
  children?: React.ReactNode;
}

export function FilterBar({
  query,
  hosts,
  onChange,
  children,
}: FilterBarProps) {
  const active = query.filters.filter(isActive).length;
  return (
    <div className="flex flex-row flex-wrap items-center gap-1 mb-(--layout-gap)">
      <input
        className={`${inputClass} flex-1 min-w-40`}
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
      <Popover
        buttonClassName={buttonClass}
        label={
          <span className="flex flex-row items-center gap-1">
            <ListFilter size={14} />
            filters
            {active > 0 && (
              <span className="bg-fg text-bg px-1 text-xs">{active}</span>
            )}
          </span>
        }
      >
        {() => (
          <FilterEditor
            filters={query.filters}
            hosts={hosts}
            onChange={(filters) => onChange({ ...query, filters })}
          />
        )}
      </Popover>
      {children}
    </div>
  );
}
