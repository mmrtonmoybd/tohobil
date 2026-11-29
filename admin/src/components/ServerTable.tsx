import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Checkbox, Group, Menu } from '@mantine/core';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, Columns3, Download } from 'lucide-react';
import { adminFetch } from '../lib/api';

export type ServerColumn<T> = {
  id: string;
  header: string;
  /** Server column name for ?sort=; omit to make the column unsortable. */
  sortKey?: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Hidden until the admin turns it on in the column chooser. */
  hiddenByDefault?: boolean;
};

type Page<T> = { data: T[]; pagination: { total: number; page: number; per_page: number; last_page: number } };

/**
 * Admin table backed by a paginated endpoint: server-side paging and sorting,
 * a column chooser remembered per table, and CSV export of every matching row.
 * `params` are the page's own filters; changing them returns to page 1.
 */
export function ServerTable<T extends { id: number | string }>({
  endpoint,
  params,
  columns,
  storageKey,
  exportName,
  reloadKey = 0,
  emptyText = 'Nothing matches these filters.',
}: {
  endpoint: string;
  params: Record<string, string>;
  columns: ServerColumn<T>[];
  storageKey: string;
  exportName?: string;
  reloadKey?: number;
  emptyText?: string;
}) {
  const [page, setPage] = useState(1);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [result, setResult] = useState<Page<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [visibility, setVisibility] = useState<VisibilityState>(() => {
    try {
      const saved = localStorage.getItem(`tohobil_admin_cols_${storageKey}`);
      if (saved) return JSON.parse(saved) as VisibilityState;
    } catch {
      // Fall back to the defaults.
    }
    return Object.fromEntries(columns.filter((c) => c.hiddenByDefault).map((c) => [c.id, false]));
  });

  const paramsKey = JSON.stringify(params);
  const [lastParamsKey, setLastParamsKey] = useState(paramsKey);
  if (lastParamsKey !== paramsKey) {
    setLastParamsKey(paramsKey);
    setPage(1);
  }

  const query = useMemo(() => {
    const sort = sorting[0];
    const column = sort ? columns.find((c) => c.id === sort.id) : undefined;
    return new URLSearchParams({
      ...JSON.parse(paramsKey),
      page: String(page),
      per_page: '25',
      ...(column?.sortKey ? { sort: column.sortKey, dir: sort.desc ? 'DESC' : 'ASC' } : {}),
    });
  }, [paramsKey, page, sorting, columns]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminFetch<Page<T>>(`${endpoint}?${query.toString()}`)
      .then((res) => {
        if (!active) return;
        setResult(res);
        setError('');
      })
      .catch((e: Error) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [endpoint, query, reloadKey]);

  useEffect(() => {
    try {
      localStorage.setItem(`tohobil_admin_cols_${storageKey}`, JSON.stringify(visibility));
    } catch {
      // Not remembered this time.
    }
  }, [storageKey, visibility]);

  const tableColumns = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        header: c.header,
        enableSorting: Boolean(c.sortKey),
        cell: (ctx) => c.cell(ctx.row.original),
      })),
    [columns],
  );

  // TanStack Table manages its own instance state.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: result?.data ?? [],
    columns: tableColumns,
    state: { sorting, columnVisibility: visibility },
    onSortingChange: (updater) => {
      setSorting(updater);
      setPage(1);
    },
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    getRowId: (row) => String(row.id),
  });

  const exportCsv = async () => {
    setExporting(true);
    try {
      const exportQuery = new URLSearchParams(query);
      exportQuery.set('export', 'csv');
      exportQuery.delete('page');
      exportQuery.delete('per_page');
      const res = await fetch(`/admin-api/v1/${endpoint}?${exportQuery.toString()}`, { credentials: 'include' });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? `Export failed (${res.status})`);
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${exportName ?? endpoint}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const pagination = result?.pagination;
  const visibleCount = table.getVisibleLeafColumns().length;

  return (
    <div className="server-table">
      <Group justify="flex-end" gap="xs" p="xs">
        <Menu closeOnItemClick={false} position="bottom-end">
          <Menu.Target>
            <Button variant="default" size="xs" leftSection={<Columns3 size={14} />}>
              Columns
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {table.getAllLeafColumns().map((column) => (
              <Menu.Item key={column.id}>
                <Checkbox
                  label={String(column.columnDef.header)}
                  checked={column.getIsVisible()}
                  disabled={column.getIsVisible() && visibleCount === 1}
                  onChange={column.getToggleVisibilityHandler()}
                />
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
        {exportName && (
          <Button variant="default" size="xs" leftSection={<Download size={14} />} loading={exporting} onClick={() => void exportCsv()}>
            Export CSV
          </Button>
        )}
      </Group>
      {error && <div className="table-error" role="alert">{error}</div>}
      <div className="table-container">
        <table className="admin-table">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const spec = columns.find((c) => c.id === header.column.id);
                  const sorted = header.column.getIsSorted();
                  return (
                    <th key={header.id} style={{ textAlign: spec?.align ?? 'left' }} aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}>
                      {header.column.getCanSort() ? (
                        <button type="button" className="th-sort" onClick={header.column.getToggleSortingHandler()}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? <ArrowUp size={12} /> : sorted === 'desc' ? <ArrowDown size={12} /> : null}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading && !result ? (
              <tr>
                <td colSpan={visibleCount} className="table-message">Loading…</td>
              </tr>
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={visibleCount} className="table-message">{emptyText}</td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} style={{ opacity: loading ? 0.6 : 1 }}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} style={{ textAlign: columns.find((c) => c.id === cell.column.id)?.align ?? 'left' }}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>
          {pagination ? `Page ${pagination.page} of ${Math.max(1, pagination.last_page)} · ${pagination.total} total` : ''}
        </span>
        <Group gap="xs">
          <Button variant="default" size="xs" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button variant="default" size="xs" disabled={!pagination || page >= pagination.last_page || loading} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </Group>
      </div>
    </div>
  );
}
