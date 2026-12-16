import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FILTER_COLUMNS,
  type Filter,
  type FilterColumn,
  facetSummary,
  keptOptions,
  ofColumn,
  onlyOption,
  RANGES,
  type Range,
  rangeOf,
  STATUS_OPTIONS,
  setColumn,
  setRange,
  TEXT_OPERATORS,
  toggleOption,
} from '#/lib/sessionFilters';
import type { RowStatus } from '#/lib/sessionRows';
import { StatusBadge } from '../StatusBadge';
import { buttonClass, inputClass } from '../ui';

export interface FilterPanelProps {
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
  hosts: string[];
  /** Sessions per value, under the other filters. */
  counts: Record<'host' | 'status', Map<string, number>>;
  range: Range;
  onRange: (range: Range) => void;
  /** Set when shown as a sheet; the docked panel has no close button. */
  onClose?: () => void;
}

const COLUMNS = Object.keys(FILTER_COLUMNS) as FilterColumn[];

/** One section per column, like Langfuse's filter sidebar, always in the same order. */
export function FilterPanel({
  filters,
  onChange,
  hosts,
  counts,
  range,
  onRange,
  onClose,
}: FilterPanelProps) {
  const [open, setOpen] = useState(
    () =>
      new Set<FilterColumn>([
        'status',
        'host',
        ...COLUMNS.filter((c) => ofColumn(filters, c).length > 0),
      ]),
  );
  const active = COLUMNS.filter((c) => ofColumn(filters, c).length > 0);

  return (
    <div className="text-sm">
      <div className="h-9 flex flex-row items-center gap-2 px-(--layout-padding)">
        <span>filters</span>
        {active.length > 0 && (
          <span className="bg-fg text-bg px-1 text-xs">{active.length}</span>
        )}
        {active.length > 0 && (
          <button
            type="button"
            className="ml-auto text-muted underline cursor-pointer hover:text-fg"
            onClick={() => onChange([])}
          >
            clear all
          </button>
        )}
        {onClose && (
          <button
            type="button"
            aria-label="close filters"
            className={`${active.length > 0 ? '' : 'ml-auto'} cursor-pointer text-muted hover:text-fg`}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {COLUMNS.map((column) => (
        <Facet
          key={column}
          column={column}
          filters={filters}
          onChange={onChange}
          expanded={open.has(column)}
          onToggle={() =>
            setOpen((prev) => {
              const next = new Set(prev);
              next.has(column) ? next.delete(column) : next.add(column);
              return next;
            })
          }
        >
          {column === 'host' || column === 'status' ? (
            <Options
              column={column}
              values={column === 'host' ? hosts : STATUS_OPTIONS}
              counts={counts[column]}
              filters={filters}
              onChange={onChange}
            />
          ) : FILTER_COLUMNS[column].type === 'string' ? (
            <Text column={column} filters={filters} onChange={onChange} />
          ) : (
            <RangeInputs
              column={column}
              filters={filters}
              onChange={onChange}
            />
          )}
        </Facet>
      ))}
      <label className="flex flex-col gap-1 px-(--layout-padding) pt-3">
        <span className="text-muted">Time range</span>
        <select
          className={inputClass}
          value={range}
          aria-label="time range"
          onChange={(e) => onRange(e.target.value as Range)}
        >
          {Object.entries(RANGES).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Facet({
  column,
  filters,
  onChange,
  expanded,
  onToggle,
  children,
}: {
  column: FilterColumn;
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const summary = facetSummary(filters, column);
  const label = FILTER_COLUMNS[column].label;
  return (
    <section>
      <div className="group relative">
        <button
          type="button"
          aria-expanded={expanded}
          className="w-full flex flex-row flex-wrap items-baseline gap-x-2 py-1.5 pl-(--layout-padding) pr-[calc(var(--layout-padding)+1.25rem)] text-left cursor-pointer hover:bg-fg/5"
          onClick={onToggle}
        >
          <span className="truncate">{label}</span>
          <span
            className={`ml-auto min-w-0 truncate ${summary ? 'font-bold' : 'text-muted'}`}
          >
            {summary ?? 'all'}
          </span>
        </button>
        {summary && (
          <button
            type="button"
            aria-label={`clear ${label} filter`}
            className="absolute right-(--layout-padding) top-1.5 cursor-pointer text-muted hover:text-red"
            onClick={() => onChange(setColumn(filters, column, []))}
          >
            <X size={14} />
          </button>
        )}
      </div>
      {expanded && <div className="px-(--layout-padding) pb-2">{children}</div>}
    </section>
  );
}

function Options({
  column,
  values,
  counts,
  filters,
  onChange,
}: {
  column: 'host' | 'status';
  values: readonly string[];
  counts: Map<string, number>;
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
}) {
  const kept = keptOptions(filters, column, values);
  return (
    <ul>
      {values.map((value) => (
        <li
          key={value}
          className="group flex flex-row items-center gap-2 py-0.5 -mx-(--layout-padding) px-(--layout-padding) hover:bg-fg/5"
        >
          <label className="flex flex-1 min-w-0 flex-row items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-fg"
              checked={kept.has(value)}
              onChange={() =>
                onChange(toggleOption(filters, column, value, values))
              }
            />
            {column === 'status' ? (
              <StatusBadge status={value as RowStatus} />
            ) : (
              <span className="truncate">{value}</span>
            )}
          </label>
          <button
            type="button"
            className="text-xs text-muted underline cursor-pointer hover:text-fg opacity-0 group-hover:opacity-100 focus:opacity-100 pointer-coarse:opacity-100"
            onClick={() => onChange(onlyOption(filters, column, value))}
          >
            only
          </button>
          <span className="w-6 text-right text-muted tabular-nums">
            {counts.get(value) ?? 0}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Text({
  column,
  filters,
  onChange,
}: {
  column: FilterColumn;
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
}) {
  const own = ofColumn(filters, column)[0];
  // Kept here too: an operator picked before any text is typed isn't a filter yet.
  const [operator, setOperator] = useState(own?.operator ?? 'contains');
  const text = (own?.value as string | undefined) ?? '';
  const write = (op: string, value: string) =>
    onChange(
      setColumn(
        filters,
        column,
        value ? [{ column, operator: op, value }] : [],
      ),
    );
  return (
    <div className="flex flex-col gap-1">
      <select
        className={inputClass}
        aria-label={`${FILTER_COLUMNS[column].label} operator`}
        value={own?.operator ?? operator}
        onChange={(e) => {
          setOperator(e.target.value);
          write(e.target.value, text);
        }}
      >
        {TEXT_OPERATORS.map((op) => (
          <option key={op} value={op}>
            {op}
          </option>
        ))}
      </select>
      <input
        className={inputClass}
        aria-label={`${FILTER_COLUMNS[column].label} text`}
        value={text}
        onChange={(e) => write(own?.operator ?? operator, e.target.value)}
      />
    </div>
  );
}

function RangeInputs({
  column,
  filters,
  onChange,
}: {
  column: FilterColumn;
  filters: Filter[];
  onChange: (filters: Filter[]) => void;
}) {
  const { min, max } = rangeOf(filters, column);
  const { label, type } = FILTER_COLUMNS[column];
  const dates = type === 'datetime';
  const input = (which: 'min' | 'max', value: string) => (
    <input
      className={`${inputClass} ${dates ? 'w-full' : 'w-0 flex-1'}`}
      type={dates ? 'datetime-local' : 'number'}
      min={dates ? undefined : 0}
      placeholder={which}
      aria-label={`${label} ${dates ? (which === 'min' ? 'from' : 'to') : which}`}
      value={value}
      onChange={(e) =>
        onChange(
          which === 'min'
            ? setRange(filters, column, e.target.value, max)
            : setRange(filters, column, min, e.target.value),
        )
      }
    />
  );
  if (dates) {
    return (
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-1">
        <span className="text-muted">from</span>
        {input('min', min)}
        <span className="text-muted">to</span>
        {input('max', max)}
      </div>
    );
  }
  return (
    <div className="flex flex-row items-center gap-1">
      {input('min', min)}
      <span className="text-muted">–</span>
      {input('max', max)}
    </div>
  );
}

/** Below xl the panel opens from the bottom, over the table. */
export function FilterSheet({
  shown,
  onClose,
  children,
}: {
  shown: number;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <>
      <button
        type="button"
        aria-label="close filters"
        className="fixed inset-0 z-80 bg-fg/30 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label="filters"
        className="fixed inset-x-0 bottom-0 z-90 h-[85svh] flex flex-col bg-bg border-t border-fg pb-[env(safe-area-inset-bottom)] sm:left-auto sm:top-0 sm:h-auto sm:w-96 sm:border-t-0 sm:border-l sm:border-muted"
      >
        <div className="flex-1 overflow-y-auto py-(--layout-padding)">
          {children}
        </div>
        <div className="border-t border-muted p-(--layout-padding)">
          <button
            type="button"
            className={`${buttonClass} w-full py-1`}
            onClick={onClose}
          >
            show {shown} sessions
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
