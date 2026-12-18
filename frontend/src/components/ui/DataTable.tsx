import React from 'react';
import { EmptyState, SkeletonBlock } from '../../motion';
import './ui.css';

export interface Column<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  loading?: boolean;
  emptyMessage?: string;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  loading = false,
  emptyMessage = 'No records found.',
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="vt-table-wrap" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SkeletonBlock height={32} radius={6} />
        <SkeletonBlock height={20} width="92%" />
        <SkeletonBlock height={20} width="84%" />
        <SkeletonBlock height={20} width="88%" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="vt-table-wrap">
        <EmptyState message={emptyMessage} />
      </div>
    );
  }

  return (
    <div className="vt-table-wrap">
      <table className="vt-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={{ textAlign: col.align || 'left' }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={keyExtractor(row)}>
              {columns.map((col) => (
                <td key={col.key} style={{ textAlign: col.align || 'left' }}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
