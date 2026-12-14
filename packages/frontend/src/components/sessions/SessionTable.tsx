import { cn } from '@pi-aggregator/design';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  type ColumnDef,
  type ExpandedState,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getSortedRowModel,
  type Row,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { importSession } from '#/lib/api';
import type { RowStatus, SessionRow } from '#/lib/sessionRows';
import {
  formatAgo,
  formatDateShortTime,
  formatDuration,
  shortPath,
} from '#/lib/utils';

// Stretches the name link over the whole row, so any cell opens the session.
const rowLink =
  'after:absolute after:inset-0 text-left cursor-pointer min-w-0 truncate';

function RowDot({ status }: { status: RowStatus }) {
  return (
    <span
      title={status}
      className={cn(
        'inline-block size-2 rounded-full shrink-0',
        status === 'working' && 'bg-yellow animate-pulse',
        status === 'needs input' && 'bg-yellow',
        status === 'idle' && 'bg-green',
        status === 'offline' && 'bg-muted',
        status === 'on disk' && 'border border-muted',
      )}
    />
  );
}

function OpenFromDisk({ row }: { row: SessionRow }) {
  const navigate = useNavigate();
  const open = useMutation({
    mutationFn: async () => {
      const { sessionId } = await importSession(row.hostId, row.file as string);
      await navigate({
        to: '/s/$hostId/$sessionId',
        params: { hostId: row.hostId, sessionId },
      });
    },
  });
  return (
    <>
      <button
        type="button"
        className={rowLink}
        disabled={open.isPending}
        onClick={() => open.mutate()}
      >
        {open.isPending ? 'opening…' : row.label}
      </button>
      {open.error && (
        <span className="relative text-red text-xs">{open.error.message}</span>
      )}
    </>
  );
}

function NameCell({ row }: { row: Row<SessionRow> }) {
  const s = row.original;
  return (
    <div
      className="flex flex-row items-center gap-1.5 min-w-0"
      style={{ paddingLeft: `${row.depth * 1.25}rem` }}
    >
      {row.getCanExpand() ? (
        <button
          type="button"
          className="relative z-10 cursor-pointer text-muted hover:text-fg"
          aria-label={
            row.getIsExpanded() ? 'collapse subagents' : 'expand subagents'
          }
          onClick={row.getToggleExpandedHandler()}
        >
          {row.getIsExpanded() ? (
            <ChevronDown size={14} />
          ) : (
            <ChevronRight size={14} />
          )}
        </button>
      ) : (
        <span className="w-3.5 shrink-0" />
      )}
      <RowDot status={s.status} />
      {s.file ? (
        <OpenFromDisk row={s} />
      ) : (
        <Link
          to="/s/$hostId/$sessionId"
          params={{ hostId: s.hostId, sessionId: s.id }}
          className={rowLink}
        >
          {s.label}
        </Link>
      )}
      {s.status === 'needs input' && (
        <span className="text-yellow shrink-0">needs input</span>
      )}
    </div>
  );
}

const time = (iso: string | null) => (iso ? new Date(iso).getTime() : -1);

const columns: ColumnDef<SessionRow>[] = [
  {
    id: 'label',
    header: 'Session',
    accessorFn: (r) => r.label.toLowerCase(),
    cell: ({ row }) => <NameCell row={row} />,
  },
  {
    id: 'host',
    header: 'Host',
    accessorFn: (r) => r.hostName,
    cell: ({ row }) => row.original.hostName,
  },
  {
    id: 'cwd',
    header: 'Directory',
    accessorFn: (r) => r.cwd,
    cell: ({ row }) => (
      <span title={row.original.cwd}>{shortPath(row.original.cwd)}</span>
    ),
  },
  {
    id: 'createdAt',
    header: 'Created',
    accessorFn: (r) => time(r.createdAt),
    cell: ({ row }) =>
      row.original.createdAt
        ? formatDateShortTime(row.original.createdAt)
        : '—',
  },
  {
    id: 'lastActiveAt',
    header: 'Last active',
    accessorFn: (r) => time(r.lastActiveAt),
    cell: ({ row }) => (
      <span title={formatDateShortTime(row.original.lastActiveAt)}>
        {formatAgo(row.original.lastActiveAt)}
      </span>
    ),
  },
  {
    id: 'duration',
    header: 'Duration',
    accessorFn: (r) => r.durationMs ?? -1,
    cell: ({ row }) =>
      row.original.durationMs === null
        ? '—'
        : formatDuration(row.original.durationMs),
  },
  {
    id: 'prompts',
    header: 'Traces',
    accessorFn: (r) => r.prompts,
    meta: { right: true },
  },
];

export interface SessionTableProps {
  rows: SessionRow[];
  sorting: SortingState;
  onSortingChange: (sorting: SortingState) => void;
}

export function SessionTable({
  rows,
  sorting,
  onSortingChange,
}: SessionTableProps) {
  const [expanded, setExpanded] = useState<ExpandedState>(true);
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, expanded },
    onSortingChange: (updater) =>
      onSortingChange(
        typeof updater === 'function' ? updater(sorting) : updater,
      ),
    onExpandedChange: setExpanded,
    getSubRows: (r) => r.subRows,
    getRowId: (r) => `${r.hostId}/${r.id}`,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    enableSortingRemoval: false,
    sortDescFirst: true,
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-sm lg:text-base border-collapse">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="border-b border-fg">
              {group.headers.map((header) => {
                const right = (
                  header.column.columnDef.meta as
                    | { right?: boolean }
                    | undefined
                )?.right;
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    key={header.id}
                    className={cn(
                      'font-normal text-muted py-1 pr-3 whitespace-nowrap',
                      right ? 'text-right' : 'text-left',
                    )}
                  >
                    <button
                      type="button"
                      className="cursor-pointer hover:text-fg inline-flex items-center gap-0.5"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                      {sorted === 'asc' && <ArrowUp size={12} />}
                      {sorted === 'desc' && <ArrowDown size={12} />}
                    </button>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className="relative border-b border-muted/30 hover:bg-fg/10"
            >
              {row.getVisibleCells().map((cell) => {
                const right = (
                  cell.column.columnDef.meta as { right?: boolean } | undefined
                )?.right;
                return (
                  <td
                    key={cell.id}
                    className={cn(
                      'py-1 pr-3 whitespace-nowrap',
                      cell.column.id === 'label'
                        ? 'max-w-[26rem]'
                        : 'text-muted',
                      right && 'text-right tabular-nums',
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                );
              })}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="py-4 text-muted">
                No sessions match.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
