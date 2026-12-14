export type ExportValue = string | number | boolean | null | undefined;

export interface DocumentColumn<Row> {
  label: string;
  value: (row: Row) => ExportValue;
  width?: number;
  format?: 'amount' | 'integer';
}

export interface DocumentTable {
  title: string;
  columns: readonly Omit<DocumentColumn<never>, 'value'>[];
  rows: readonly (readonly ExportValue[])[];
}

export interface ExportDocument {
  title: string;
  filename: string;
  company?: string;
  details?: readonly (readonly [string, ExportValue])[];
  tables: readonly DocumentTable[];
  orientation?: 'portrait' | 'landscape';
  theme?: { primary: string; soft: string };
}

export function documentTable<Row>(
  title: string,
  rows: readonly Row[],
  columns: readonly DocumentColumn<Row>[],
): DocumentTable {
  return {
    title,
    columns: columns.map(({ label, width, format }) => ({ label, width, format })),
    rows: rows.map((row) => columns.map(({ value }) => value(row))),
  };
}

export const exportCompany = 'DNS Import & Export (Pvt) Ltd';
export const exportNumberFormat = '#,##0.00;(#,##0.00);0.00';

export function printedAt(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date) + ' (Asia/Colombo)';
}

export function displayValue(value: ExportValue, format?: 'amount' | 'integer'): string {
  if (value == null) return '';
  if (typeof value !== 'number' || !format) return String(value);
  const decimals = format === 'amount' ? 2 : 0;
  const text = Math.abs(value).toLocaleString('en-LK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return value < 0 ? `(${text})` : text;
}

export function exportOrientation(document: ExportDocument) {
  return document.orientation ?? (document.tables.some((table) => table.columns.length > 6) ? 'landscape' : 'portrait');
}
