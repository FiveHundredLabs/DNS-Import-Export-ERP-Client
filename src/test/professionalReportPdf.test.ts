import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { documentTable } from '../services/documentExport';
import { buildExcel } from '../services/documentExport/excel';
import { buildPdf } from '../services/documentExport/pdf';
import { displayValue } from '../services/documentExport/model';
import type { ExportDocument } from '../services/documentExport';
import { collectPages } from '../utils/collectPages';
import { journalAuditDocument, paymentVoucherDocument, printableFinanceVoucher, profitLossDocument } from '../features/finance/services/financeExportDocuments';

const printed = new Date('2026-12-12T07:35:27.000Z');
const report: ExportDocument = {
  title: 'General Ledger Statement',
  filename: 'General_Ledger',
  details: [['Period', '2026-12-01 to 2026-12-12']],
  tables: [
    documentTable('Transactions', Array.from({ length: 150 }, (_, index) => ({
      // A string beginning with "=" must remain literal in Excel.
      reference: index === 0 ? '=1+1' : `ROW-${String(index + 1).padStart(3, '0')}`,
      description: index === 17 ? `${'Long account line '.repeat(800)}END-OF-LONG-ROW` : 'Journal settlement',
      debit: index === 0 ? -2150.25 : index,
    })), [
      { label: 'Reference', value: (row) => row.reference },
      { label: 'Description', value: (row) => row.description, width: 3 },
      { label: 'Debit (LKR)', value: (row) => row.debit, format: 'amount' },
    ]),
  ],
};

describe('Finance document exports', () => {
  it('renders every PDF page from data, repeats headers and stamps only the final page', () => {
    const pdf = buildPdf(report, printed);
    const pages = pdf.internal.pages.slice(1).map((lines) => lines.join('\n'));
    expect(pdf.output().startsWith('%PDF-')).toBe(true);
    expect(pages.length).toBeGreaterThan(3);
    pages.forEach((page, index) => {
      expect(page).toContain('(Reference)');
      expect(page).toContain(`(Page ${index + 1} of ${pages.length})`);
      expect(page.includes('System generated')).toBe(index === pages.length - 1);
    });
    expect(pages.at(-1)).toContain('13:05:27');
    const text = pages.join('\n');
    expect(text).toContain('ROW-002');
    expect(text).toContain('ROW-150');
    expect(text).toContain('END-OF-LONG-ROW');
    expect(text).not.toMatch(/Signature|Prepared By|Board Seal/);
    expect(displayValue(-2150.25, 'amount')).toBe('(2,150.25)');
  });

  it('keeps wide PDF exports in A4 portrait even when the workbook uses landscape', () => {
    const columns = Array.from({ length: 8 }, (_, index) => ({
      label: `Field ${index + 1}`,
      value: (row: string[]) => row[index],
    }));
    const wideReport: ExportDocument = {
      title: 'Wide Finance Report',
      filename: 'Wide_Report',
      orientation: 'landscape',
      tables: [documentTable('Transactions', [Array.from({ length: 8 }, (_, index) => `Value ${index + 1}`)], columns)],
    };
    const pdf = buildPdf(wideReport, printed);
    expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(595.28);
    expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(841.89);
    expect(pdf.internal.pages[1].join('\n')).toContain('Value 8');
  });

  it('writes a real workbook with all rows, numeric amounts and printable repeating headers', () => {
    const files = unzipSync(new Uint8Array(buildExcel(report, printed)));
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
    const workbook = strFromU8(files['xl/workbook.xml']);
    expect(strFromU8(files['[Content_Types].xml'])).toContain('spreadsheetml.sheet.main+xml');
    expect(sheet).toContain('<c r="A6" s="0" t="inlineStr"><is><t xml:space="preserve">=1+1</t>');
    expect(sheet).toContain('<c r="C6" s="3"><v>-2150.25</v>');
    expect(sheet).toContain('ROW-150');
    expect(sheet).toContain('END-OF-LONG-ROW');
    expect(sheet).toContain('fitToWidth="1" fitToHeight="0"');
    expect(sheet).toContain('System generated | Printed');
    expect(workbook).toContain("'Transactions'!$5:$5");
  });

  it('exports a saved API voucher with its actual status, accounts, and reference', () => {
    const voucher = printableFinanceVoucher({
      id: 'voucher-id',
      voucherNumber: 'PV-0031',
      type: 'PAYMENT',
      transactionDate: '2026-12-12T00:00:00.000Z',
      amount: '2500.7500',
      liquidAccountId: 'bank',
      liquidAccount: { id: 'bank', code: '1017', name: 'Settlement Account' },
      offsetAccountId: 'offset',
      offsetAccount: { id: 'offset', code: '2010', name: 'Accounts Payable' },
      partyName: 'Test supplier',
      narration: 'Bill settlement',
      paymentMethod: 'BANK_TRANSFER',
      referenceNumber: 'BANK-124',
      journalEntryId: 'journal',
      journalEntry: { id: 'journal', entryNumber: 'JE-093', status: 'POSTED' },
      createdBy: { id: 'user', fullName: 'Finance clerk' },
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    });
    const document = paymentVoucherDocument(voucher);
    expect(document.details).toContainEqual(['Status', 'POSTED']);
    expect(document.details).toContainEqual(['Reference', 'BANK-124']);
    expect(document.tables[0].rows).toEqual([
      ['Bill settlement', '1017 Settlement Account', '2010 Accounts Payable', 2500.75],
    ]);
  });

  it('prints readable journal references and account lines while preserving raw workbook references', () => {
    const internalId = 'fc0680be-5aae-4649-9328-a416b1c0de67';
    const first = {
      id: 'internal-journal', entryNumber: 'JE-20261209-00005', date: '2026-12-09',
      source: 'SALES', status: 'POSTED', description: 'Customer invoice INV-20261209-00005',
      reference: internalId, totalDebit: 1803.7, totalCredit: 1803.7,
      createdBy: 'finance', createdAt: '2026-12-09',
      lines: [{ id: 'line', accountId: 'account', accountCode: '1020', accountName: 'Trade Debtors', debit: 1803.7, credit: 0 }],
    } as const;
    const document = journalAuditDocument([
      { ...first, lines: [...first.lines] },
      { ...first, id: 'second', entryNumber: 'JE-20261209-00006', reference: 'BANK-123', lines: [...first.lines] },
    ], '2026-12', []);
    const pdf = buildPdf(document, printed);
    const body = pdf.internal.pages.slice(1).flat().join('\n');
    expect(body).not.toContain(internalId);
    expect(body).toContain('Ref BANK-123');
    expect(body).toContain('1020 Trade Debtors');
    expect(body).toContain('1,803.70');
    expect(document.tables[0].rows[0]).toContain(internalId);
  });

  it('keeps rows present only in the prior reporting period', () => {
    const statement = {
      dateRange: { start: '2026-12-01', end: '2026-12-31' },
      revenueItems: [], totalRevenue: 0, cogsItems: [], totalCogs: 0, grossProfit: 0,
      expenseItems: [], totalOperatingExpenses: 0, netOperatingProfit: 0,
    };
    const exported = profitLossDocument(statement, {
      ...statement,
      dateRange: { start: '2026-11-01', end: '2026-11-30' },
      revenueItems: [{ accountId: 'old-account', accountName: 'Prior revenue', code: '04100', amount: 240 }],
      totalRevenue: 240,
    });
    expect(exported.tables[1].rows).toEqual([['04100', 'Prior revenue', 0, 240]]);
  });
});

describe('Report API pagination', () => {
  const first = { data: ['1', '2'], meta: { page: 1, total: 3, pageSize: 2 } };

  it('reads through the final API page', async () => {
    const rows = await collectPages(first, async (page) => ({
      data: ['3'], meta: { page, total: 3, pageSize: 2 },
    }), (id) => id);
    expect(rows).toEqual(['1', '2', '3']);
  });

  it('rejects an overlapping page rather than exporting a duplicate or missing row', async () => {
    await expect(collectPages(first, async (page) => ({
      data: ['2'], meta: { page, total: 3, pageSize: 2 },
    }), (id) => id)).rejects.toThrow('Report data changed during export');
  });
});
