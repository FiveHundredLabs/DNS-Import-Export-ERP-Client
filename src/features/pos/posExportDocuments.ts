import { documentTable, type ExportDocument } from '../../services/documentExport';
import type { DayEndClosingSummary, SessionSummary } from '../../types/pos';

type AmountRow = readonly [label: string, amount: number | undefined];

const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short',
});

function amountTable(title: string, rows: AmountRow[], emphasized: string[]) {
  const included = rows.filter(([, amount]) => amount != null);
  return {
    ...documentTable(title, included, [
      { label: 'Measure', value: ([label]) => label, width: 3 },
      { label: 'Amount (LKR)', value: ([, amount]) => amount, format: 'amount' },
    ]),
    emphasizeRows: included.flatMap(([label], index) => emphasized.includes(label) ? [index] : []),
  };
}

export function posDayEndDocument(summary: DayEndClosingSummary): ExportDocument {
  const date = summary.date.slice(0, 10);
  return {
    title: 'POS Day-End Closing Preview',
    filename: `POS_Day_End_${date}`,
    details: [['Business date', date], ['Transactions', summary.totalTransactions], ['Data source', 'POS demo data']],
    tables: [
      amountTable('Sales and Tender', [
        ['Gross sales', summary.grossSales], ['Discounts', summary.totalDiscounts], ['Net sales', summary.netSales],
        ['Cash', summary.cashSales], ['Card', summary.cardSales], ['Bank transfer', summary.bankTransferSales],
        ['Cheque', summary.chequeSales], ['Refunds', summary.refundTotals], ['Voids', summary.voidTotals],
      ], ['Net sales']),
      amountTable('Cash Reconciliation', [
        ['Opening float', summary.openingCashTotal], ['Cash in', summary.cashInTotal], ['Cash out', summary.cashOutTotal],
        ['Cash refunds', summary.cashRefundsTotal], ['Cash handovers', summary.cashHandoversTotal],
        ['Expected cash', summary.expectedClosingCash], ['Counted cash', summary.actualClosingCash],
        ['Variance', summary.cashDiscrepancy],
      ], ['Variance']),
      documentTable('Terminal Reconciliation', summary.terminalSummaries, [
        { label: 'Terminal', value: (row) => [row.terminalCode, row.terminalName].filter(Boolean).join(' / '), width: 2 },
        { label: 'Net sales (LKR)', value: (row) => row.totalSales, format: 'amount' },
        { label: 'Cash sales (LKR)', value: (row) => row.cashSales, format: 'amount' },
        { label: 'Expected (LKR)', value: (row) => row.expectedCash, format: 'amount' },
        { label: 'Counted (LKR)', value: (row) => row.actualCash, format: 'amount' },
        { label: 'Variance (LKR)', value: (row) => row.difference, format: 'amount' },
      ]),
      documentTable('Cashier Reconciliation', summary.cashierSummaries, [
        { label: 'Cashier', value: (row) => row.cashierName, width: 2 },
        { label: 'Shifts', value: (row) => row.shiftsCount, format: 'integer' },
        { label: 'Transactions', value: (row) => row.transactionsCount, format: 'integer' },
        { label: 'Net sales (LKR)', value: (row) => row.totalSales, format: 'amount' },
        { label: 'Variance (LKR)', value: (row) => row.cashDifference, format: 'amount' },
      ]),
    ],
  };
}

export function posShiftDocument(summary: SessionSummary): ExportDocument {
  const { session, reconciliation } = summary;
  const counted = session.actualCash != null;
  return {
    title: 'POS Shift Reconciliation Preview',
    filename: `POS_Shift_${session.sessionNumber}`,
    details: [
      ['Shift', session.sessionNumber], ['Status', session.status.replace(/_/g, ' ')],
      ['Cashier', session.cashierName], ['Terminal', session.terminalCode],
      ['Opened (Colombo)', dateTime.format(new Date(session.openedAt))],
      ['Closed (Colombo)', session.closedAt && dateTime.format(new Date(session.closedAt))],
      ['Data source', 'POS demo data'], ['Notes', session.notes],
    ],
    tables: [
      amountTable('Sales and Tender', [
        ['Total sales', session.totalSales], ['Cash', summary.cashSalesTotal], ['Card', summary.cardSalesTotal],
        ['Cheque', summary.chequeSalesTotal], ['Bank transfer', summary.bankTransferSalesTotal],
        ['Split payments', summary.splitSalesTotal], ['Refunds', summary.totalRefunds], ['Voids', summary.totalVoids],
        ['Net sales', summary.netSales],
      ], ['Net sales']),
      amountTable('Cash Reconciliation', [
        ['Opening float', reconciliation.openingBalance], ['Cash sales', reconciliation.cashSales],
        ['Cash in', reconciliation.cashIn], ['Cash out', reconciliation.cashOut],
        ['Cash refunds', reconciliation.cashRefunds], ['Cash handovers', reconciliation.cashHandovers],
        ['Expected cash', reconciliation.expectedCash], ['Counted cash', session.actualCash],
        ['Variance', counted ? reconciliation.difference : undefined],
      ], ['Expected cash', 'Variance']),
      ...(summary.cashTransactions.length ? [documentTable('Cash Movements', summary.cashTransactions, [
        { label: 'Time (Colombo)', value: (row) => dateTime.format(new Date(row.timestamp)), width: 1.3 },
        { label: 'Movement', value: (row) => row.type.replace(/_/g, ' ') },
        { label: 'Reason / Reference', value: (row) => [row.reason, row.referenceNumber].filter(Boolean).join('\n'), width: 2.1 },
        { label: 'Recorded by', value: (row) => row.performedByName, width: 1.4 },
        { label: 'Amount (LKR)', value: (row) => row.amount, format: 'amount' },
      ])] : []),
    ],
  };
}
