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

export const OPERATORS: Record<ColumnType, readonly string[]> = {
  options: ['any of', 'none of'],
  string: ['contains', 'does not contain', '='],
  datetime: ['>', '<'],
  number: ['=', '>', '<', '>=', '<='],
  duration: ['>', '<'],
};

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

export function newFilter(column: FilterColumn): Filter {
  const type = FILTER_COLUMNS[column].type;
  return {
    column,
    operator: OPERATORS[type][0],
    value: type === 'options' ? [] : '',
  };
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

function matches(row: SessionRow, query: SessionQuery, now: number) {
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
    if (subRows.length > 0 || matches(row, query, now)) {
      result.push({ ...row, subRows });
    }
  }
  return result;
}

export const STATUS_OPTIONS: readonly RowStatus[] = STATUSES;
