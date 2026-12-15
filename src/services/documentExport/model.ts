export type ExportValue = string | number | boolean | null | undefined;

interface ColumnLayout {
  label: string;
  width?: number;
  format?: 'amount' | 'integer';
}

export interface DocumentColumn<Row> extends ColumnLayout {
  value: (row: Row) => ExportValue;
  pdf?: false | Partial<ColumnLayout & { value: (row: Row) => ExportValue }>;
}

type TableContent = {
  columns: readonly ColumnLayout[];
  rows: readonly (readonly ExportValue[])[];
};

export interface DocumentTable extends TableContent {
  title: string;
  pdf?: TableContent;
  emphasizeRows?: readonly number[];
}

export interface ExportDocument {
  title: string;
  filename: string;
  company?: string;
  details?: readonly (readonly [string, ExportValue])[];
  tables: readonly DocumentTable[];
  orientation?: 'portrait' | 'landscape';
  theme?: { primary: string; soft: string };
  pdfAmount?: { label: string; amount: number };
}

export function documentTable<Row>(
  title: string,
  rows: readonly Row[],
  columns: readonly DocumentColumn<Row>[],
): DocumentTable {
  function content(layout: readonly DocumentColumn<Row>[]): TableContent {
    return {
      columns: layout.map(({ label, width, format }) => ({ label, width, format })),
      rows: rows.map((row) => layout.map(({ value }) => value(row))),
    };
  }

  const table = { title, ...content(columns) };
  if (!columns.some((column) => column.pdf !== undefined)) return table;
  const pdfColumns = columns.filter(({ pdf }) => pdf !== false).map(({ pdf, ...column }) => ({
    ...column,
    ...(pdf || {}),
  }));
  return { ...table, pdf: content(pdfColumns) };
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
