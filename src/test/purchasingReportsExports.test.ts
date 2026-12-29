import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { documentTable } from '../services/documentExport';
import { buildExcel } from '../services/documentExport/excel';
import { buildPdf } from '../services/documentExport/pdf';
import type { ExportDocument } from '../services/documentExport';

const printed = new Date('2026-12-14T04:00:00.000Z');
const rows = Array.from({ length: 120 }, (_, index) => ({
  period: `2026-${String((index % 12) + 1).padStart(2, '0')}`,
  supplier: `Supplier ${index + 1}`,
  receipts: index + 1,
  acceptedValue: (index + 1) * 1234.5,
}));
const columns = [
  { label: 'Period', value: (row: (typeof rows)[number]) => row.period },
  { label: 'Supplier', value: (row: (typeof rows)[number]) => row.supplier },
  { label: 'GRNs', value: (row: (typeof rows)[number]) => row.receipts, format: 'integer' as const },
  { label: 'Accepted value (LKR)', value: (row: (typeof rows)[number]) => row.acceptedValue, format: 'amount' as const },
];
const report: ExportDocument = {
  title: 'Supplier Purchase Report',
  filename: 'Supplier_Purchase_Report',
  details: [
    ['Period', '2026-01-01 to 2026-12-14'],
    ['Search', 'All suppliers'],
    ['Suppliers', rows.length],
  ],
  tables: [documentTable('Supplier summary', rows, columns)],
  orientation: 'landscape',
  theme: { primary: '#253783', soft: '#F1F4FC' },
};

describe('Purchasing report PDF and Excel exports', () => {
  it('creates a readable multi-page PDF with repeated headings, filters and page numbers', () => {
    const pdf = buildPdf(report, printed);
    const pages = pdf.internal.pages.slice(1).map((content) => content.join('\n'));
    expect(pdf.output().startsWith('%PDF-')).toBe(true);
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((page, index) => {
      expect(page).toContain(index === 0 ? '(Supplier summary)' : '(Supplier summary \\(continued\\))');
      expect(page).toContain('(Period)');
      expect(page).toContain(`(Page ${index + 1} of ${pages.length})`);
    });
    const content = pages.join('\n');
    expect(pages[0]).toContain('(PERIOD)');
    expect(pages[0]).toContain('(2026-01-01 to 2026-12-14)');
    expect(content).toContain('(Supplier 120)');
    expect(content).toContain('(148,140.00)');
    expect(content).toContain('0.15 0.22 0.51 rg');
  });

  it('creates a valid XLSX workbook with filtered data, identifiers, and numeric cells', () => {
    const archive = unzipSync(new Uint8Array(buildExcel(report, printed)));
    const sheet = strFromU8(archive['xl/worksheets/sheet1.xml']);
    const styleSheet = strFromU8(archive['xl/styles.xml']);
    const workbook = strFromU8(archive['xl/workbook.xml']);
    expect(strFromU8(archive['[Content_Types].xml'])).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml',
    );
    expect(sheet).toContain('Supplier Purchase Report');
    expect(sheet).toContain('2026-01-01 to 2026-12-14');
    expect(sheet).toContain('Supplier 120');
    expect(sheet).toContain('<v>148140</v>');
    expect(sheet).toContain('fitToWidth="1" fitToHeight="0"');
    expect(styleSheet).toContain('FF253783');
    expect(styleSheet).toContain('FFFFFFFF');
    expect(workbook).toContain("'Supplier summary'!$7:$7");
  });
});
