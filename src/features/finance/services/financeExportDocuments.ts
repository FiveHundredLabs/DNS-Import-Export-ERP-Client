import { documentTable } from '../../../services/documentExport';
import type { DocumentColumn, ExportDocument, ExportValue } from '../../../services/documentExport';
import type { PaymentVoucher } from '../../../types/cashbook';
import type { FinanceVoucher } from '../../../api/finance/vouchers/vouchers.types';
import type {
  BalanceSheetReport, GeneralLedgerAccountReport, JournalEntry, ProfitLossReport, TrialBalanceReport, VatReport,
} from '../api/types';

type Period = { start: string; end: string };
type AccountAmount = ProfitLossReport['revenueItems'][number];
type SummaryRow = readonly [string, number, number?];
const periodText = (range: Period) => `${range.start.slice(0, 10)} to ${range.end.slice(0, 10)}`;

function totals(title: string, rows: readonly SummaryRow[], compare = false, emphasizeRows?: number[]) {
  const columns: DocumentColumn<SummaryRow>[] = [
    { label: 'Measure', value: ([label]) => label, width: 3 },
    { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount' },
  ];
  if (compare) columns.push({ label: 'Prior (LKR)', value: ([,, prior]) => prior, format: 'amount' });
  return { ...documentTable(title, rows, columns), emphasizeRows };
}

function accountAmounts(title: string, current: AccountAmount[], prior?: AccountAmount[]) {
  const currentById = new Map(current.map((item) => [item.accountId, item.amount]));
  const priorById = new Map(prior?.map((item) => [item.accountId, item.amount]));
  const accounts = new Map([...prior ?? [], ...current].map((item) => [item.accountId, item]));
  const columns: DocumentColumn<AccountAmount>[] = [
    { label: 'Code', value: (row) => row.code, width: 0.75 },
    { label: 'Account', value: (row) => row.accountName, width: 3 },
    { label: 'Amount (LKR)', value: (row) => currentById.get(row.accountId) ?? 0, format: 'amount' },
  ];
  if (prior) columns.push({ label: 'Prior (LKR)', value: (row) => priorById.get(row.accountId) ?? 0, format: 'amount' });
  return documentTable(title, [...accounts.values()].sort((a, b) => a.code.localeCompare(b.code)), columns);
}

export function profitLossDocument(report: ProfitLossReport, prior?: ProfitLossReport | null): ExportDocument {
  return {
    title: 'Profit and Loss Statement',
    filename: `Profit_and_Loss_${report.dateRange.start}_to_${report.dateRange.end}`,
    details: [['Period', periodText(report.dateRange)], ['Prior period', prior && periodText(prior.dateRange)]],
    tables: [
      totals('Statement Summary', [
        ['Total revenue', report.totalRevenue, prior?.totalRevenue],
        ['Cost of goods sold', report.totalCogs, prior?.totalCogs],
        ['Gross profit', report.grossProfit, prior?.grossProfit],
        ['Operating expenses', report.totalOperatingExpenses, prior?.totalOperatingExpenses],
        ['Net operating profit', report.netOperatingProfit, prior?.netOperatingProfit],
      ], Boolean(prior), [2, 4]),
      accountAmounts('Revenue', report.revenueItems, prior?.revenueItems),
      accountAmounts('Cost of Goods Sold', report.cogsItems, prior?.cogsItems),
      accountAmounts('Operating Expenses', report.expenseItems, prior?.expenseItems),
    ],
  };
}

export function balanceSheetDocument(report: BalanceSheetReport, prior?: BalanceSheetReport | null): ExportDocument {
  const date = report.asOfDate.slice(0, 10);
  return {
    title: 'Balance Sheet', filename: `Balance_Sheet_${date}`,
    details: [['As of', date], ['Prior date', prior?.asOfDate.slice(0, 10)], ['Status', report.isBalanced ? 'Balanced' : 'Out of balance']],
    tables: [
      totals('Statement Summary', [
        ['Current assets', report.totalCurrentAssets, prior?.totalCurrentAssets],
        ['Non-current assets', report.totalNonCurrentAssets, prior?.totalNonCurrentAssets],
        ['Total assets', report.totalAssets, prior?.totalAssets],
        ['Current liabilities', report.totalCurrentLiabilities, prior?.totalCurrentLiabilities],
        ['Long-term liabilities', report.totalLongTermLiabilities, prior?.totalLongTermLiabilities],
        ['Total liabilities', report.totalLiabilities, prior?.totalLiabilities],
        ['Retained earnings', report.retainedEarnings, prior?.retainedEarnings],
        ['Total equity', report.totalEquity, prior?.totalEquity],
        ['Total liabilities and equity', report.totalLiabilitiesAndEquity, prior?.totalLiabilitiesAndEquity],
        ['Difference', report.discrepancy, prior?.discrepancy],
      ], Boolean(prior), [2, 5, 7, 8, 9]),
      accountAmounts('Current Assets', report.currentAssets, prior?.currentAssets),
      accountAmounts('Non-current Assets', report.nonCurrentAssets, prior?.nonCurrentAssets),
      accountAmounts('Current Liabilities', report.currentLiabilities, prior?.currentLiabilities),
      accountAmounts('Long-term Liabilities', report.longTermLiabilities, prior?.longTermLiabilities),
      accountAmounts('Equity', report.equityItems, prior?.equityItems),
    ],
  };
}

export function trialBalanceDocument(report: TrialBalanceReport): ExportDocument {
  const date = report.asOfDate.slice(0, 10);
  return {
    title: 'Trial Balance', filename: `Trial_Balance_${date}`,
    details: [['As of', date], ['Status', report.isBalanced ? 'Balanced' : 'Out of balance']],
    tables: [
      documentTable('Account Balances', report.items, [
        { label: 'Code', value: (row) => row.code, width: 0.65 },
        { label: 'Account', value: (row) => row.name, width: 2.3 },
        { label: 'Classification', value: (row) => row.accountClass, width: 1.35 },
        { label: 'Debit (LKR)', value: (row) => row.debit, format: 'amount' },
        { label: 'Credit (LKR)', value: (row) => row.credit, format: 'amount' },
      ]),
      totals('Trial Balance Totals', [['Debit', report.totalDebit], ['Credit', report.totalCredit], ['Difference', report.discrepancy]], false, [2]),
    ],
  };
}

export function ledgerDocument(report: GeneralLedgerAccountReport): ExportDocument {
  return {
    title: 'General Ledger Statement',
    filename: `General_Ledger_${report.account.code}_${report.dateRange.start}_to_${report.dateRange.end}`,
    details: [['Account', `${report.account.code} ${report.account.name}`.trim()], ['Period', periodText(report.dateRange)]],
    tables: [
      totals('Account Summary', [
        ['Opening balance', report.openingBalance], ['Period debits', report.totalDebits],
        ['Period credits', report.totalCredits], ['Closing balance', report.closingBalance],
      ], false, [3]),
      documentTable('Transactions', report.transactions, [
        { label: 'Date', value: (row) => row.date, pdf: false },
        { label: 'Journal', value: (row) => row.entryNumber, width: 1.2,
          pdf: { label: 'Journal / Date', width: 1.55, value: (row) => [row.entryNumber, row.date].join('\n') } },
        { label: 'Source', value: (row) => row.source.replace(/_/g, ' '), width: 1.2, pdf: false },
        { label: 'Description', value: (row) => row.description, width: 2.5,
          pdf: { width: 3.1, value: (row) => [row.source.replace(/_/g, ' '), row.description].filter(Boolean).join('\n') } },
        { label: 'Debit (LKR)', value: (row) => row.debit, format: 'amount' },
        { label: 'Credit (LKR)', value: (row) => row.credit, format: 'amount' },
        { label: 'Balance (LKR)', value: (row) => row.runningBalance, format: 'amount', width: 1.15 },
      ]),
    ],
  };
}

export function vatDocument(report: VatReport): ExportDocument {
  const sales = report.transactions;
  const purchases = report.purchaseTransactions ?? [];
  const summary: SummaryRow[] = [
    ['Net output VAT', report.vatCollected], ['Net input VAT', report.vatPaidOnPurchases], ['Net VAT position', report.netVatPayable],
  ];
  if (sales.length || report.taxableSales) summary.unshift(['Taxable sales', report.taxableSales]);
  return {
    title: 'VAT Summary', filename: `VAT_Summary_${report.dateRange.start}_to_${report.dateRange.end}`,
    details: [['Period', periodText(report.dateRange)]],
    tables: [
      totals('VAT Position', summary, false, [summary.length - 1]),
      ...(report.outputVat && report.inputVat ? [totals('VAT account movements', [
        ['Output VAT credits', report.outputVat.credits],
        ['Output VAT debit adjustments', report.outputVat.debits],
        ['Input VAT debits', report.inputVat.debits],
        ['Input VAT credit adjustments', report.inputVat.credits],
      ])] : []),
      ...(sales.length ? [documentTable('Sales and Output VAT', sales, [
        { label: 'Date', value: (row) => row.date, pdf: false },
        { label: 'Invoice', value: (row) => row.invoiceNumber,
          pdf: { label: 'Invoice / Date', width: 1.6, value: (row) => [row.invoiceNumber, row.date].join('\n') } },
        { label: 'Customer', value: (row) => row.customerName, width: 2,
          pdf: { label: 'Customer / TIN', width: 2.3,
            value: (row) => [row.customerName, row.customerTin && `TIN ${row.customerTin}`].filter(Boolean).join('\n') } },
        { label: 'TIN', value: (row) => row.customerTin, pdf: false },
        { label: 'Taxable (LKR)', value: (row) => row.taxableAmount, format: 'amount' },
        { label: 'VAT (LKR)', value: (row) => row.vatAmount, format: 'amount' },
        { label: 'SVAT (LKR)', value: (row) => row.svatAmount, format: 'amount' },
      ])] : []),
      ...(purchases.length ? [documentTable('Purchases and Input VAT', purchases, [
        { label: 'Date', value: (row) => row.date, pdf: false },
        { label: 'Bill', value: (row) => row.billNumber,
          pdf: { label: 'Bill / Date', width: 1.6, value: (row) => [row.billNumber, row.date].join('\n') } },
        { label: 'Supplier', value: (row) => row.supplierName, width: 2,
          pdf: { label: 'Supplier / TIN', width: 2.3,
            value: (row) => [row.supplierName, row.supplierTin && `TIN ${row.supplierTin}`].filter(Boolean).join('\n') } },
        { label: 'TIN', value: (row) => row.supplierTin, pdf: false },
        { label: 'Taxable (LKR)', value: (row) => row.taxableAmount, format: 'amount' },
        { label: 'VAT (LKR)', value: (row) => row.vatAmount, format: 'amount' },
        { label: 'SVAT (LKR)', value: (row) => row.svatAmount, format: 'amount' },
      ])] : []),
    ],
  };
}

function journalNarration(row: JournalEntry) {
  const reference = row.reference?.trim();
  const internalId = reference && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reference);
  const visibleReference = reference && !internalId && !row.description?.includes(reference);
  return [row.description, visibleReference && `Ref ${reference}`].filter(Boolean).join('\n');
}

export function journalAuditDocument(
  journals: JournalEntry[], month: string, filters: ExportDocument['details'],
): ExportDocument {
  return {
    title: 'Monthly Journal Transaction Audit', filename: `Monthly_Journal_Audit_${month}`,
    details: [['Month', month], ['Matching journals', journals.length], ...filters ?? []],
    tables: [
      documentTable('Journal Entries', journals, [
        { label: 'Date', value: (row) => row.date, pdf: false },
        { label: 'Journal', value: (row) => row.entryNumber, width: 1.2,
          pdf: { label: 'Journal / Date', width: 1.55, value: (row) => [row.entryNumber, row.date].join('\n') } },
        { label: 'Source', value: (row) => row.source.replace(/_/g, ' '), width: 1.3, pdf: false },
        { label: 'Status', value: (row) => row.status === 'VOIDED' ? 'Reversed' : row.status.replace(/_/g, ' '),
          pdf: { label: 'Source / Status', width: 1.4,
            value: (row) => [row.source.replace(/_/g, ' '), row.status === 'VOIDED' ? 'Reversed' : row.status.replace(/_/g, ' ')].join('\n') } },
        { label: 'Reference', value: (row) => row.reference, pdf: false },
        { label: 'Description', value: (row) => row.description, width: 2.2, pdf: { width: 3, value: journalNarration } },
        { label: 'Debit (LKR)', value: (row) => row.totalDebit, format: 'amount' },
        { label: 'Credit (LKR)', value: (row) => row.totalCredit, format: 'amount' },
      ]),
      documentTable('Journal Lines', journals.flatMap((journal) => journal.lines.map((line) => ({ journal, line }))), [
        { label: 'Journal', value: ({ journal }) => journal.entryNumber, width: 1.2 },
        { label: 'Account code', value: ({ line }) => line.accountCode, pdf: false },
        { label: 'Account', value: ({ line }) => line.accountName, width: 2,
          pdf: { value: ({ line }) => [line.accountCode, line.accountName].filter(Boolean).join(' ') } },
        { label: 'Description', value: ({ line }) => line.description, width: 2 },
        { label: 'Debit (LKR)', value: ({ line }) => line.debit, format: 'amount' },
        { label: 'Credit (LKR)', value: ({ line }) => line.credit, format: 'amount' },
      ]),
    ],
  };
}

export type PrintableVoucherData = Omit<PaymentVoucher, 'category' | 'cashAccountCode' | 'status'> & {
  cashAccountCode: string;
  status: string;
  category?: PaymentVoucher['category'];
  referenceNumber?: string;
};

export function printableFinanceVoucher(voucher: FinanceVoucher): PrintableVoucherData {
  return {
    id: voucher.id,
    voucherNumber: voucher.voucherNumber,
    date: voucher.transactionDate,
    voucherType: voucher.type,
    payeeOrPayer: voucher.partyName ?? '',
    amount: Number(voucher.amount),
    cashAccountCode: voucher.liquidAccount?.code ?? '',
    cashAccountName: voucher.liquidAccount?.name ?? '',
    offsetAccountId: voucher.offsetAccountId,
    offsetAccountCode: voucher.offsetAccount?.code ?? '',
    offsetAccountName: voucher.offsetAccount?.name ?? '',
    description: voucher.narration,
    status: voucher.journalEntry?.status ?? '',
    createdBy: voucher.createdBy?.id ?? '',
    createdByName: voucher.createdBy?.fullName ?? '',
    glJournalId: voucher.journalEntryId,
    paymentMethod: voucher.paymentMethod,
    referenceNumber: voucher.referenceNumber ?? undefined,
    chequeNumber: voucher.chequeNumber ?? undefined,
    bankName: voucher.bankName ?? undefined,
    createdAt: voucher.createdAt,
    updatedAt: voucher.updatedAt,
  };
}

export function paymentVoucherDocument(voucher: PrintableVoucherData, draftPreview = false): ExportDocument {
  return {
    title: draftPreview ? 'Draft Payment Voucher' : voucher.voucherType === 'PAYMENT' ? 'Payment Voucher' : 'Cash Receipt Voucher',
    filename: voucher.voucherNumber,
    pdfAmount: { label: 'Voucher amount', amount: voucher.amount },
    details: [
      ['Voucher', voucher.voucherNumber], ['Date', voucher.date.slice(0, 10)], ...(draftPreview || voucher.status !== 'APPROVED' ? [['Status', draftPreview ? 'Draft' : voucher.status.replace(/_/g, ' ')] as const] : []),
      [voucher.voucherType === 'PAYMENT' ? 'Payee' : 'Payer', voucher.payeeOrPayer],
      ['Category', voucher.category?.replace(/_/g, ' ')], ['Payment method', voucher.paymentMethod?.replace(/_/g, ' ')],
      ['Reference', voucher.referenceNumber], ['Bank', voucher.bankName], ['Cheque number', voucher.chequeNumber], ['Rejection reason', voucher.rejectionReason],
    ],
    tables: [documentTable('Voucher Details', [voucher], [
      { label: 'Description', value: (row) => row.description, width: 2.4 },
      { label: 'Cash / Bank account', value: (row) => `${row.cashAccountCode} ${row.cashAccountName}`, width: 1.5 },
      { label: 'Offset account', value: (row) => `${row.offsetAccountCode} ${row.offsetAccountName}`, width: 1.5 },
      { label: 'Amount (LKR)', value: (row) => row.amount, format: 'amount', pdf: false },
    ])],
  };
}

export function receiptApprovalDocument(receipt: {
  receiptNumber: string; customerName: string; customerCode?: string; collectorName: string;
  collectedAt: string; status: string; paymentMethod: string; amount: number;
  bankName?: ExportValue; chequeNumber?: ExportValue; rejectionReason?: ExportValue;
}): ExportDocument {
  return {
    title: 'Collection Receipt', filename: receipt.receiptNumber,
    details: [
      ['Receipt', receipt.receiptNumber], ['Collection date', receipt.collectedAt.slice(0, 10)],
      ['Customer', receipt.customerName], ['Customer code', receipt.customerCode],
      ...(receipt.status !== 'APPROVED' ? [['Status', receipt.status.replace(/_/g, ' ')] as const] : []), ['Method', receipt.paymentMethod.replace(/_/g, ' ')],
      ['Bank', receipt.bankName], ['Cheque number', receipt.chequeNumber], ['Rejection reason', receipt.rejectionReason],
    ],
    tables: [totals('Receipt Totals', [['Collected', receipt.amount]], false, [0])],
  };
}
