import React from 'react';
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
      <div className="vt-table-wrap" style={{ padding: '24px', textAlign: 'center' }}>
        <p className="body-sm">Loading records…</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="vt-table-wrap" style={{ padding: '32px', textAlign: 'center' }}>
        <p className="body-sm">{emptyMessage}</p>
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
