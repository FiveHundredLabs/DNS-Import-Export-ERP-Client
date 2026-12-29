import { financePosApi } from '../../api/pos/finance-register.api';
import type { PosCashMovementType } from '../../api/pos/finance-register.api';
import type { CashTransaction, POSSession, POSTransaction, POSTransactionItem, SessionSummary } from '../../types/pos';

type Money = string | number;
type NumericFields<T, K extends keyof T> = Omit<T, K> & { [P in K]: Money };
type RegisterItem = {
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  quantity: number;
  unitPrice: Money;
  lineTotal: Money;
  taxPercentage: Money;
  discountPercentage: Money;
};
type RegisterTransaction = NumericFields<
  Pick<POSTransaction, 'id' | 'receiptNumber' | 'sessionId' | 'status' | 'paymentMethod' | 'cashierId' | 'cashierName' | 'createdAt' | 'subtotal' | 'totalAmount' | 'taxTotal' | 'discountTotal'>,
  'subtotal' | 'totalAmount' | 'taxTotal' | 'discountTotal'
> & {
  items: RegisterItem[];
  customerName: string | null;
  cashTendered: Money | null;
  changeGiven: Money | null;
  cashAmount: Money;
  cardAmount: Money;
  bankTransferAmount: Money;
  chequeAmount: Money;
  chequeNumber: string | null;
  chequeBankName: string | null;
  chequeDate: string | null;
};
type RegisterSession = NumericFields<
  Omit<POSSession, 'closedAt' | 'notes' | 'expectedCash' | 'actualCash' | 'cashDifference'>,
  'openingBalance' | 'totalSales' | 'cashInTotal' | 'cashOutTotal' | 'cashRefundsTotal' | 'cashHandoverTotal'
> & {
  closedAt: string | null;
  notes: string | null;
  expectedCash: Money | null;
  actualCash: Money | null;
  cashDifference: Money | null;
};
type RegisterMovement = Omit<CashTransaction, 'type' | 'amount' | 'timestamp'> & {
  type: PosCashMovementType;
  amount: Money;
  createdAt: string;
};
type RegisterSessionDetail = RegisterSession & {
  transactions: RegisterTransaction[];
  cashMovements: RegisterMovement[];
  refunds: Array<{ totalRefundAmount: Money }>;
};
const optionalMoney = (value: Money | null) => value === null ? undefined : Number(value);

function toReceipt(row: RegisterTransaction): POSTransaction {
  return {
    ...row,
    customerName: row.customerName ?? undefined,
    subtotal: Number(row.subtotal),
    totalAmount: Number(row.totalAmount),
    discountTotal: Number(row.discountTotal),
    taxTotal: Number(row.taxTotal),
    cashTendered: optionalMoney(row.cashTendered),
    changeGiven: optionalMoney(row.changeGiven),
    chequeDetails: row.chequeNumber && row.chequeBankName && row.chequeDate
      ? { chequeNumber: row.chequeNumber, bankName: row.chequeBankName, chequeDate: row.chequeDate }
      : undefined,
    items: row.items.map(item => ({
      productId: item.productId,
      productNameSnapshot: item.productName,
      skuSnapshot: item.sku,
      barcodeSnapshot: item.barcode,
      quantity: item.quantity,
      unitPriceSnapshot: Number(item.unitPrice),
      discountPercentage: Number(item.discountPercentage),
      taxPercentage: Number(item.taxPercentage),
      lineTotal: Number(item.lineTotal),
    })),
  };
}

function toSession(row: RegisterSession): POSSession {
  return {
    ...row,
    closedAt: row.closedAt ?? undefined,
    notes: row.notes ?? undefined,
    openingBalance: Number(row.openingBalance),
    totalSales: Number(row.totalSales),
    cashInTotal: Number(row.cashInTotal),
    cashOutTotal: Number(row.cashOutTotal),
    cashRefundsTotal: Number(row.cashRefundsTotal),
    cashHandoverTotal: Number(row.cashHandoverTotal),
    expectedCash: optionalMoney(row.expectedCash),
    actualCash: optionalMoney(row.actualCash),
    cashDifference: optionalMoney(row.cashDifference),
  };
}

export async function listRegisterReceipts() {
  const rows = await financePosApi.listTransactions<RegisterTransaction[]>();
  return rows.map(toReceipt);
}

export async function listRegisterSessions() {
  const rows = await financePosApi.listSessions<RegisterSession[]>();
  return rows.map(toSession);
}

export async function readRegisterSummary(id: string): Promise<SessionSummary> {
  const detail = await financePosApi.getSession<RegisterSessionDetail>(id);
  const session = toSession(detail);
  const sales = detail.transactions.filter(row => row.status !== 'VOIDED');
  const cashSalesTotal = sales.reduce((sum, row) => sum + Number(row.cashAmount), 0);
  const cashRefunds = session.cashRefundsTotal ?? 0;
  const cashHandovers = session.cashHandoverTotal ?? 0;
  const expectedCash = session.expectedCash ?? Number((
    session.openingBalance + cashSalesTotal + session.cashInTotal - session.cashOutTotal - cashRefunds - cashHandovers
  ).toFixed(4));
  const difference = session.cashDifference ?? 0;
  const totalRefunds = detail.refunds.reduce((sum, refund) => sum + Number(refund.totalRefundAmount), 0);

  return {
    session,
    transactions: detail.transactions.map(toReceipt),
    cashTransactions: detail.cashMovements.map(movement => ({
      ...movement,
      amount: Number(movement.amount),
      timestamp: movement.createdAt,
    })),
    cashSalesTotal,
    cardSalesTotal: sales.reduce((sum, row) => sum + Number(row.cardAmount), 0),
    chequeSalesTotal: sales.reduce((sum, row) => sum + Number(row.chequeAmount), 0),
    bankTransferSalesTotal: sales.reduce((sum, row) => sum + Number(row.bankTransferAmount), 0),
    splitSalesTotal: sales.reduce((sum, row) => sum + (row.paymentMethod === 'SPLIT' ? Number(row.totalAmount) : 0), 0),
    totalRefunds,
    totalVoids: detail.transactions.reduce((sum, row) => sum + (row.status === 'VOIDED' ? Number(row.totalAmount) : 0), 0),
    netSales: sales.reduce((sum, row) => sum + Number(row.totalAmount), 0) - totalRefunds,
    reconciliation: {
      openingBalance: session.openingBalance,
      cashSales: cashSalesTotal,
      cashIn: session.cashInTotal,
      cashOut: session.cashOutTotal,
      cashRefunds,
      cashHandovers,
      expectedCash,
      actualCash: session.actualCash ?? 0,
      difference,
      isBalanced: difference === 0,
      status: difference === 0 ? 'BALANCED' : difference > 0 ? 'OVER' : 'SHORT',
    },
  };
}
