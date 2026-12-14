import { type RowStatus, type SessionRow, STATUSES } from './sessionRows.ts';

export type ColumnType =
  'options' | 'string' | 'datetime' | 'number' | 'duration';

export const FILTER_COLUMNS = {
  host: { label: 'Host', type: 'options' },
  status: { label: 'Status', type: 'options' },
  label: { label: 'Title', type: 'string' },
  cwd: { label: 'Directory', type: 'string' },
  createdAt: { label: 'Created', type: 'datetime' },
  lastActiveAt: { label: 'Last active', type: 'datetime' },
  duration: { label: 'Duration (min)', type: 'duration' },
  prompts: { label: 'Traces', type: 'number' },
} as const satisfies Record<string, { label: string; type: ColumnType }>;

export type FilterColumn = keyof typeof FILTER_COLUMNS;

export const TEXT_OPERATORS = ['contains', 'does not contain', '='] as const;

/** `value` is string[] for options columns; a datetime-local string, number text or text otherwise. */
export interface Filter {
  column: FilterColumn;
  operator: string;
  value: string | string[];
}

export const RANGES = {
  all: 'All time',
  '24h': 'Past 24 hours',
  '7d': 'Past 7 days',
  '30d': 'Past 30 days',
} as const;
export type Range = keyof typeof RANGES;
const RANGE_MS: Record<Range, number> = {
  all: Number.POSITIVE_INFINITY,
  '24h': 864e5,
  '7d': 7 * 864e5,
  '30d': 30 * 864e5,
};

export interface SessionQuery {
  q: string;
  range: Range;
  filters: Filter[];
}

/** Filters still being typed (no value yet) don't filter anything. */
export const isActive = (f: Filter) =>
  Array.isArray(f.value) ? f.value.length > 0 : f.value.trim() !== '';

function compare(operator: string, actual: number, expected: number) {
  switch (operator) {
    case '>':
      return actual > expected;
    case '<':
      return actual < expected;
    case '>=':
      return actual >= expected;
    case '<=':
      return actual <= expected;
    default:
      return actual === expected;
  }
}

export function matchesFilter(row: SessionRow, f: Filter): boolean {
  if (!isActive(f)) {
    return true;
  }
  switch (f.column) {
    case 'host':
    case 'status': {
      const values = f.value as string[];
      const actual = f.column === 'host' ? row.hostName : row.status;
      return values.includes(actual) === (f.operator === 'any of');
    }
    case 'label':
    case 'cwd': {
      const actual = (f.column === 'label' ? row.label : row.cwd).toLowerCase();
      const expected = (f.value as string).toLowerCase();
      if (f.operator === '=') {
        return actual === expected;
      }
      return actual.includes(expected) === (f.operator === 'contains');
    }
    case 'createdAt':
    case 'lastActiveAt': {
      const actual =
        f.column === 'createdAt' ? row.createdAt : row.lastActiveAt;
      const expected = new Date(f.value as string).getTime();
      return (
        actual !== null &&
        !Number.isNaN(expected) &&
        compare(f.operator, new Date(actual).getTime(), expected)
      );
    }
    case 'duration':
      return (
        row.durationMs !== null &&
        compare(f.operator, row.durationMs, Number(f.value) * 60_000)
      );
    case 'prompts':
      return compare(f.operator, row.prompts, Number(f.value));
  }
}

/** The row itself, without its children. */
export function matchesRow(row: SessionRow, query: SessionQuery, now: number) {
  const q = query.q.trim().toLowerCase();
  if (
    q &&
    ![row.label, row.cwd, row.hostName, row.id].some((v) =>
      v.toLowerCase().includes(q),
    )
  ) {
    return false;
  }
  if (now - new Date(row.lastActiveAt).getTime() > RANGE_MS[query.range]) {
    return false;
  }
  return query.filters.every((f) => matchesFilter(row, f));
}

/** A row stays when it matches or any of its subagent children does; children are filtered too. */
export function filterRows(
  rows: SessionRow[],
  query: SessionQuery,
  now = Date.now(),
): SessionRow[] {
  const result: SessionRow[] = [];
  for (const row of rows) {
    const subRows = filterRows(row.subRows, query, now);
    if (subRows.length > 0 || matchesRow(row, query, now)) {
      result.push({ ...row, subRows });
    }
  }
  return result;
}

export const STATUS_OPTIONS: readonly RowStatus[] = STATUSES;

// Facets: the filter sidebar has one section per column, which owns every filter on that column.

export const ofColumn = (filters: Filter[], column: FilterColumn) =>
  filters.filter((f) => f.column === column && isActive(f));

/** Replaces the column's filters, keeping the others in order. */
export const setColumn = (
  filters: Filter[],
  column: FilterColumn,
  next: Filter[],
) => [...filters.filter((f) => f.column !== column), ...next];

/** Values a row keeps for an options column: checked in the sidebar. No filter keeps all. */
export function keptOptions(
  filters: Filter[],
  column: FilterColumn,
  all: readonly string[],
) {
  const f = ofColumn(filters, column)[0];
  if (!f) {
    return new Set(all);
  }
  const values = f.value as string[];
  return new Set(
    f.operator === 'any of' ? values : all.filter((v) => !values.includes(v)),
  );
}

/**
 * Checkbox click. Unchecking from "all" excludes ("none of"); while only a few are kept it stays
 * an inclusion list ("any of"). Back to all kept, the filter goes away.
 */
export function toggleOption(
  filters: Filter[],
  column: FilterColumn,
  value: string,
  all: readonly string[],
): Filter[] {
  const f = ofColumn(filters, column)[0];
  const kept = keptOptions(filters, column, all);
  if (kept.has(value)) {
    kept.delete(value);
  } else {
    kept.add(value);
  }
  if (all.every((v) => kept.has(v))) {
    return setColumn(filters, column, []);
  }
  const next =
    f?.operator === 'any of'
      ? { column, operator: 'any of', value: all.filter((v) => kept.has(v)) }
      : { column, operator: 'none of', value: all.filter((v) => !kept.has(v)) };
  return setColumn(filters, column, [next]);
}

export const onlyOption = (
  filters: Filter[],
  column: FilterColumn,
  value: string,
) =>
  setColumn(filters, column, [{ column, operator: 'any of', value: [value] }]);

/** Range facets (numbers, durations, dates): `>=` min and `<=` max; either may be empty. */
export function rangeOf(filters: Filter[], column: FilterColumn) {
  const own = ofColumn(filters, column);
  const find = (ops: string[]) =>
    (own.find((f) => ops.includes(f.operator))?.value as string | undefined) ??
    '';
  return { min: find(['>=', '>', '=']), max: find(['<=', '<', '=']) };
}

export function setRange(
  filters: Filter[],
  column: FilterColumn,
  min: string,
  max: string,
): Filter[] {
  return setColumn(filters, column, [
    ...(min ? [{ column, operator: '>=', value: min }] : []),
    ...(max ? [{ column, operator: '<=', value: max }] : []),
  ]);
}

const shortDate = (value: string) => value.replace('T', ' ').slice(0, 16);

/** The chip on a facet header: "all", "idle", "3 selected", "not laptop", `contains "x"`, "2–10". */
export function facetSummary(filters: Filter[], column: FilterColumn) {
  const own = ofColumn(filters, column);
  const type = FILTER_COLUMNS[column].type;
  if (own.length === 0) {
    return null;
  }
  if (type === 'options') {
    const values = own[0].value as string[];
    if (own[0].operator === 'any of') {
      return values.length === 1 ? values[0] : `${values.length} selected`;
    }
    return values.length === 1
      ? `not ${values[0]}`
      : `not ${values.length} values`;
  }
  if (type === 'string') {
    return own.length === 1
      ? `${own[0].operator} "${own[0].value as string}"`
      : `${own.length} conditions`;
  }
  const { min, max } = rangeOf(filters, column);
  const show = (v: string) => (type === 'datetime' ? shortDate(v) : v);
  const unit = type === 'duration' ? ' min' : '';
  if (min && max) {
    return min === max
      ? `${show(min)}${unit}`
      : `${show(min)}–${show(max)}${unit}`;
  }
  return min ? `≥ ${show(min)}${unit}` : `≤ ${show(max)}${unit}`;
}

/** Sessions per value of an options column, under every filter except that column's own. */
export function optionCounts(
  rows: SessionRow[],
  query: SessionQuery,
  column: 'host' | 'status',
  now = Date.now(),
) {
  const others = {
    ...query,
    filters: query.filters.filter((f) => f.column !== column),
  };
  const counts = new Map<string, number>();
  const visit = (list: SessionRow[]) => {
    for (const row of list) {
      if (matchesRow(row, others, now)) {
        const value = column === 'host' ? row.hostName : row.status;
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      visit(row.subRows);
    }
  };
  visit(rows);
  return counts;
}
