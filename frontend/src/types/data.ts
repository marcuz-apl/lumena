export type ColumnType = 'string' | 'number' | 'date';

export interface ColumnMeta {
  name: string;
  type: ColumnType;
  samples: (string | number | null)[];
}

export type DataCell = string | number | null;
export type DataRow = Record<string, DataCell>;

export interface DataTable {
  columns: ColumnMeta[];
  rows: DataRow[];
  detectedShape: 'long' | 'wide';
}

export type ColumnMapping = Record<string, string | undefined>;
export type MissingValueMode = 'carry-forward' | 'interpolate' | 'zero';
