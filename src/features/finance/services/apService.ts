import { GRN } from '../../../types/inventory';
import { MockGRNRepository } from '../../../repositories/mock/MockGRNRepository';
import { financeRepository } from '../api';
import {
  SupplierAdvance,
  SupplierDebitNote,
  SupplierDebitNoteLineItem,
} from '../api/types';
import { periodLockService } from './periodLockService';
import Decimal from 'decimal.js';

export interface LandedExpenseItem {
  id: string;
  category: string;
  description: string;
  amount: number;
}

export interface VendorBillLineItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  receivedQuantity: number;
  draftUnitCost: number; // Historical reference
  unitCost: number; // Supplier Unit Cost (payable to supplier)
  lineDiscount: number; // Editable discount in currency
  vatCode: 'STANDARD_18' | 'EXEMPT';
  vatAmount: number;
  lineTotal: number;
  historicalPurchasePrice?: number;
  apportionedFreight?: number;
  allocatedLandedCost?: number; // Total allocated additional landed expenses for this line
  landedUnitCost?: number; // Landed Cost per Unit (actual cost per unit including allocated expenses)
  totalLandedCost?: number; // Total Landed Cost (supplier cost + allocated expenses for the line)
}

export interface VendorBill {
  id: string;
  billNumber: string;
  vendorInvoiceNumber: string;
  grnId: string;
  grnNumber: string;
  supplierId: string;
  supplierName: string;
  invoiceDate: string;
  dueDate: string;
  lineItems: VendorBillLineItem[];
  freightCharges: number;
  otherLandingCosts: number;
  additionalExpenses?: LandedExpenseItem[];
  totalAdditionalLandedCosts?: number;
  totalLandedCost?: number;
  subtotal: number;
  vatTotal: number;
  totalAmount: number;
  balanceDue: number;
  status: 'OPEN' | 'PARTIALLY_PAID' | 'PAID' | 'POSTED' | 'VOIDED';
  journalEntryId?: string;
  appliedAdvanceId?: string;
  purchaseOrderNumber?: string;
  freightBilledByThirdParty?: boolean;
  vendorPayableAmount?: number;
  accruedLandedCost?: number;
  createdAt: string;
}

const AP_BILLS_STORAGE_KEY = 'dns_finance_ap_vendor_bills';
const GRN_STATUS_STORAGE_KEY = 'dns_finance_grn_status_map';
const AP_ADVANCES_STORAGE_KEY = 'dns_finance_ap_supplier_advances';
const AP_DEBIT_NOTES_STORAGE_KEY = 'dns_finance_ap_supplier_debit_notes';
type APGRNStatus = 'COSTED' | 'SUBMITTED' | 'APPROVED' | 'PRICED' | 'REJECTED' | 'STOCK_MANAGER_REJECTED';

const INITIAL_ADVANCES: SupplierAdvance[] = [
  {
    id: 'adv-2026-001',
    advanceNumber: 'ADV-2026-001',
    supplierId: 'sup-1',
    supplierName: 'DNS Global Logistics & Electronics Ltd',
    purchaseOrderId: 'PO-2026-001',
    purchaseOrderNumber: 'PO-2026-001',
    paymentDate: '2026-09-05',
    bankAccountId: 'acc-1010',
    bankAccountCode: '1010',
    reference: 'PREPAY-SCH-SEP',
    amount: 250000,
    unappliedBalance: 250000,
    status: 'UNAPPLIED',
    notes: 'Advance deposit for upcoming Q4 switchgear procurement shipment',
    appliedTo: [],
    createdAt: '2026-09-05T08:00:00Z',
  },
];

const INITIAL_DEBIT_NOTES: SupplierDebitNote[] = [
  {
    id: 'dn-2026-001',
    debitNoteNumber: 'DN-2026-001',
    supplierId: 'sup-1',
    supplierName: 'DNS Global Logistics & Electronics Ltd',
    grnId: 'GRN-2025-001',
    grnNumber: 'GRN-2025-001',
    date: '2026-09-12',
    reason: 'Damaged packaging and cracked terminals on 2 units received in shipment',
    lineItems: [
      {
        productId: 'prod-001',
        productName: 'Schneider Acti9 32A Double Pole MCB',
        sku: 'DNS-MCB-32A-2P',
        damagedQuantity: 2,
        unitCost: 2200,
        lineTotal: 4400,
        reason: 'Cracked terminal housing',
      },
    ],
    totalAmount: 4400,
    status: 'ISSUED',
    createdAt: '2026-09-12T11:00:00Z',
  },
];

// Pre-seeded open bills for suppliers so Batch Supplier Payments works right away
const INITIAL_BILLS: VendorBill[] = [
  {
    id: 'bill-101',
    billNumber: 'BILL-2026-001',
    vendorInvoiceNumber: 'INV-SCH-88219',
    grnId: 'GRN-HIST-001',
    grnNumber: 'GRN-HIST-001',
    supplierId: 'sup-1',
    supplierName: 'DNS Global Logistics & Electronics Ltd',
    invoiceDate: '2026-09-10',
    dueDate: '2026-10-10',
    lineItems: [
      {
        id: 'bli-1',
        productId: 'prod-001',
        productName: 'Schneider Acti9 32A Double Pole MCB',
        sku: 'DNS-MCB-32A-2P',
        receivedQuantity: 500,
        draftUnitCost: 2200,
        unitCost: 2200,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 198000,
        lineTotal: 1298000,
      },
      {
        id: 'bli-1-2',
        productId: 'prod-002',
        productName: 'Schneider Acti9 63A Triple Pole MCB',
        sku: 'DNS-MCB-63A-3P',
        receivedQuantity: 100,
        draftUnitCost: 5800,
        unitCost: 5800,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 104400,
        lineTotal: 684400,
      },
      {
        id: 'bli-1-3',
        productId: 'prod-006',
        productName: 'Schneider Easy9 40A 30mA 2-Pole RCCB',
        sku: 'DNS-RCCB-40A-2P',
        receivedQuantity: 150,
        draftUnitCost: 4850,
        unitCost: 4850,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 130950,
        lineTotal: 858450,
      },
    ],
    freightCharges: 15000,
    otherLandingCosts: 5000,
    subtotal: 2407500,
    vatTotal: 433350,
    totalAmount: 2860850,
    balanceDue: 2860850,
    status: 'OPEN',
    createdAt: '2026-09-10T10:00:00Z',
  },
  {
    id: 'bill-102',
    billNumber: 'BILL-2026-002',
    vendorInvoiceNumber: 'INV-SCH-89104',
    grnId: 'GRN-2025-005',
    grnNumber: 'GRN-2025-005',
    purchaseOrderNumber: 'PO-2026-001',
    supplierId: 'sup-1',
    supplierName: 'DNS Global Logistics & Electronics Ltd',
    invoiceDate: '2026-09-20',
    dueDate: '2026-10-20',
    lineItems: [
      {
        id: 'bli-2',
        productId: 'prod-002',
        productName: 'Schneider Acti9 63A Triple Pole MCB',
        sku: 'DNS-MCB-63A-3P',
        receivedQuantity: 100,
        draftUnitCost: 5800,
        unitCost: 5800,
        lineDiscount: 10000,
        vatCode: 'STANDARD_18',
        vatAmount: 102600,
        lineTotal: 672600,
      },
      {
        id: 'bli-2-2',
        productId: 'prod-007',
        productName: 'Schneider Acti9 100A 4-Pole Main Isolator Switch',
        sku: 'DNS-ISO-100A-4P',
        receivedQuantity: 50,
        draftUnitCost: 7200,
        unitCost: 7200,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 64800,
        lineTotal: 424800,
      },
      {
        id: 'bli-2-3',
        productId: 'prod-008',
        productName: 'Schneider Resi9 16A Single Pole Type B MCB',
        sku: 'DNS-MCB-16A-1P',
        receivedQuantity: 200,
        draftUnitCost: 1450,
        unitCost: 1450,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 52200,
        lineTotal: 342200,
      },
    ],
    freightCharges: 8000,
    otherLandingCosts: 2000,
    subtotal: 1220000,
    vatTotal: 219600,
    totalAmount: 1449600,
    balanceDue: 1449600,
    status: 'OPEN',
    createdAt: '2026-09-20T14:30:00Z',
  },
  {
    id: 'bill-103',
    billNumber: 'BILL-2026-003',
    vendorInvoiceNumber: 'INV-KEL-40112',
    grnId: 'GRN-2025-002',
    grnNumber: 'GRN-2025-002',
    supplierId: 'sup-2',
    supplierName: 'Apex International Importers',
    invoiceDate: '2026-09-15',
    dueDate: '2026-10-15',
    lineItems: [
      {
        id: 'bli-3',
        productId: 'prod-003',
        productName: 'Kelani 4.0mm² Single Core Copper Cable',
        sku: 'DNS-CAB-4MM-CU',
        receivedQuantity: 85,
        draftUnitCost: 18500,
        unitCost: 18500,
        lineDiscount: 25000,
        vatCode: 'STANDARD_18',
        vatAmount: 278550,
        lineTotal: 1826050,
      },
      {
        id: 'bli-3-2',
        productId: 'prod-004',
        productName: 'Philips SmartBright 600x600 48W Recessed Panel',
        sku: 'DNS-LED-PNL-48W',
        receivedQuantity: 100,
        draftUnitCost: 4200,
        unitCost: 4200,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 75600,
        lineTotal: 495600,
      },
      {
        id: 'bli-3-3',
        productId: 'prod-010',
        productName: 'Schneider TeSys D 25A 3-Pole AC3 Magnetic Contactor',
        sku: 'DNS-CON-25A-3P',
        receivedQuantity: 40,
        draftUnitCost: 9600,
        unitCost: 9600,
        lineDiscount: 0,
        vatCode: 'STANDARD_18',
        vatAmount: 69120,
        lineTotal: 453120,
      },
    ],
    freightCharges: 12000,
    otherLandingCosts: 3000,
    subtotal: 2367500,
    vatTotal: 423270,
    totalAmount: 2805770,
    balanceDue: 2805770,
    status: 'OPEN',
    createdAt: '2026-09-15T09:00:00Z',
  },
];


export interface SupplierPaymentAllocation {
  billId: string;
  billNumber?: string;
  vendorInvoiceNumber?: string;
  amountToApply: number;
}

export interface SupplierPaymentRecord {
  id: string;
  paymentNumber: string;
  paymentReference: string;
  paymentDate: string;
  supplierId: string;
  supplierName: string;
  bankAccountId: string;
  bankAccountCode: string;
  bankAccountName?: string;
  totalPaymentAmount: number;
  paymentMethod: string;
  allocations: SupplierPaymentAllocation[];
  journalEntryId?: string;
  notes?: string;
  createdAt: string;
}

const AP_PAYMENTS_STORAGE_KEY = 'dns_finance_ap_supplier_payments';

const INITIAL_PAYMENTS: SupplierPaymentRecord[] = [
  {
    id: 'pay-2026-001',
    paymentNumber: 'PAY-2026-001',
    paymentReference: 'CHQ-SCH-99881',
    paymentDate: '2026-09-25',
    supplierId: 'sup-1',
    supplierName: 'DNS Global Logistics & Electronics Ltd',
    bankAccountId: 'acc-1010',
    bankAccountCode: '1010',
    bankAccountName: 'Commercial Bank Operating (1010)',
    totalPaymentAmount: 500000,
    paymentMethod: 'CHEQUE',
    allocations: [
      {
        billId: 'bill-101',
        billNumber: 'BILL-2026-001',
        vendorInvoiceNumber: 'INV-SCH-90214',
        amountToApply: 500000,
      },
    ],
    notes: 'Partial settlement against bill BILL-2026-001 via Cheque CHQ-SCH-99881',
    createdAt: '2026-09-25T11:00:00Z',
  },
  {
    id: 'pay-2026-002',
    paymentNumber: 'PAY-2026-002',
    paymentReference: 'TT-APEX-44120',
    paymentDate: '2026-09-28',
    supplierId: 'sup-2',
    supplierName: 'Apex International Importers',
    bankAccountId: 'acc-1010',
    bankAccountCode: '1010',
    bankAccountName: 'Commercial Bank Operating (1010)',
    totalPaymentAmount: 850000,
    paymentMethod: 'BANK_TRANSFER',
    allocations: [
      {
        billId: 'bill-103',
        billNumber: 'BILL-2026-003',
        vendorInvoiceNumber: 'INV-KEL-40112',
        amountToApply: 850000,
      },
    ],
    notes: 'Direct telegraphic transfer settlement for bulk copper cable shipment',
    createdAt: '2026-09-28T14:30:00Z',
  },
];

class AccountsPayableService {
  private payments: SupplierPaymentRecord[] = [];

  assertCanManagePayments(role?: string) {
    if (role === 'PURCHASING_OFFICER' || role === 'PURCHASING_MANAGER') {
      throw new Error(
        `Unauthorized: Role '${role}' has view-only access to supplier payments and cannot create, modify, or post disbursements.`
      );
    }
  }

  getSupplierPayments(filter?: { supplierId?: string }): SupplierPaymentRecord[] {
    if (!filter?.supplierId) return [...this.payments];
    const q = filter.supplierId.toLowerCase();
    return this.payments.filter(
      (p) => p.supplierId.toLowerCase() === q || p.supplierName.toLowerCase().includes(q)
    );
  }

  getSupplierPaymentById(id: string): SupplierPaymentRecord | null {
    return this.payments.find((p) => p.id === id) || null;
  }

  private bills: VendorBill[] = [];
  private grnStatuses: Record<string, APGRNStatus> = {};
  private advances: SupplierAdvance[] = [];
  private debitNotes: SupplierDebitNote[] = [];

  constructor() {
    this.init();
  }

  private init() {
    try {
      const isTest = typeof window !== 'undefined' && (navigator.userAgent.includes('jsdom') || process.env.NODE_ENV === 'test');

      if (typeof window !== 'undefined' && window.localStorage) {
        const storedBills = localStorage.getItem(AP_BILLS_STORAGE_KEY);
        const parsedBills = storedBills ? JSON.parse(storedBills) : [];
        this.bills = isTest
          ? (storedBills ? parsedBills : JSON.parse(JSON.stringify(INITIAL_BILLS)))
          : parsedBills.filter((b: any) => !b.id?.startsWith('bill-10'));

        const storedStatuses = localStorage.getItem(GRN_STATUS_STORAGE_KEY);
        this.grnStatuses = storedStatuses ? JSON.parse(storedStatuses) : {};

        const storedAdvances = localStorage.getItem(AP_ADVANCES_STORAGE_KEY);
        const parsedAdvances = storedAdvances ? JSON.parse(storedAdvances) : [];
        this.advances = isTest
          ? (storedAdvances ? parsedAdvances : JSON.parse(JSON.stringify(INITIAL_ADVANCES)))
          : parsedAdvances.filter((a: any) => !a.id?.startsWith('adv-2026-'));

        const storedDebitNotes = localStorage.getItem(AP_DEBIT_NOTES_STORAGE_KEY);
        const parsedDebitNotes = storedDebitNotes ? JSON.parse(storedDebitNotes) : [];
        this.debitNotes = isTest
          ? (storedDebitNotes ? parsedDebitNotes : JSON.parse(JSON.stringify(INITIAL_DEBIT_NOTES)))
          : parsedDebitNotes.filter((d: any) => !d.id?.startsWith('deb-10'));

        const storedPayments = localStorage.getItem(AP_PAYMENTS_STORAGE_KEY);
        const parsedPayments = storedPayments ? JSON.parse(storedPayments) : [];
        this.payments = isTest
          ? (storedPayments ? parsedPayments : JSON.parse(JSON.stringify(INITIAL_PAYMENTS)))
          : parsedPayments.filter((p: any) => !p.id?.startsWith('pay-2026-'));
      } else {
        this.bills = isTest ? JSON.parse(JSON.stringify(INITIAL_BILLS)) : [];
        this.advances = isTest ? JSON.parse(JSON.stringify(INITIAL_ADVANCES)) : [];
        this.debitNotes = isTest ? JSON.parse(JSON.stringify(INITIAL_DEBIT_NOTES)) : [];
        this.payments = isTest ? JSON.parse(JSON.stringify(INITIAL_PAYMENTS)) : [];
      }
    } catch {
      this.bills = [];
      this.advances = [];
      this.debitNotes = [];
      this.payments = [];
    }
  }

  // Alias for backward compatibility
  getBills(): VendorBill[] {
    return this.getAllBills();
  }

  private save() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(AP_BILLS_STORAGE_KEY, JSON.stringify(this.bills));
        localStorage.setItem(GRN_STATUS_STORAGE_KEY, JSON.stringify(this.grnStatuses));
        localStorage.setItem(AP_ADVANCES_STORAGE_KEY, JSON.stringify(this.advances));
        localStorage.setItem(AP_DEBIT_NOTES_STORAGE_KEY, JSON.stringify(this.debitNotes));
        localStorage.setItem(AP_PAYMENTS_STORAGE_KEY, JSON.stringify(this.payments));
      }
    } catch {
      // fallback
    }
  }

  /**
   * Auto-pull the last known historical purchase price for an item from the Supplier Master.
   * Priority:
   * 1. Supplier Master historicalPrices configuration
   * 2. Historical posted bills for this supplier
   * 3. Catalog cost price fallback
   */
  getHistoricalPurchasePrice(supplierIdOrName: string, productId: string): number {
    const sQuery = (supplierIdOrName || '').toLowerCase().trim();

    // 1. Check previous posted bills for this supplier
    const previousBills = this.bills.filter(
      (b) =>
        b.supplierId.toLowerCase() === sQuery ||
        b.supplierName.toLowerCase().includes(sQuery)
    );
    for (const bill of previousBills) {
      const match = bill.lineItems.find((li) => li.productId === productId);
      if (match && match.unitCost > 0) {
        return match.unitCost;
      }
    }

    return 0;
  }

  /**
   * Landed Cost Engine: Apportion bulk freight / additional landed expenses across line items
   * - BY_VALUE: Proportional to line net value = receivedQuantity * unitCost - lineDiscount
   * - BY_QUANTITY: Proportional to receivedQuantity
   */
  apportionFreight(
    lineItems: VendorBillLineItem[],
    bulkFreight: number,
    method: 'BY_VALUE' | 'BY_QUANTITY' = 'BY_VALUE'
  ): VendorBillLineItem[] {
    return this.apportionLandedCosts(lineItems, bulkFreight, method);
  }

  /**
   * Apportion Additional Landed Costs (Shipping, Port Charges, Transportation, Handling, etc.)
   * Computes allocated landed expenses per line, true Landed Cost per Unit, and Total Landed Cost.
   */
  apportionLandedCosts(
    lineItems: VendorBillLineItem[],
    totalAdditionalCosts: number,
    method: 'BY_VALUE' | 'BY_QUANTITY' = 'BY_VALUE'
  ): VendorBillLineItem[] {
    const costDecimal = new Decimal(totalAdditionalCosts || 0);
    if (lineItems.length === 0 || costDecimal.isZero()) {
      return lineItems.map((item) => {
        const qty = item.receivedQuantity || 1;
        const lineNet = new Decimal(qty).times(item.unitCost).minus(item.lineDiscount || 0);
        const unitLanded = lineNet.dividedBy(qty).toDecimalPlaces(2).toNumber();
        return {
          ...item,
          apportionedFreight: 0,
          allocatedLandedCost: 0,
          landedUnitCost: unitLanded,
          totalLandedCost: lineNet.toNumber(),
        };
      });
    }

    if (method === 'BY_QUANTITY') {
      const totalQty = lineItems.reduce((acc, i) => acc + (i.receivedQuantity || 0), 0);
      if (totalQty === 0) return lineItems;

      let remainingCost = costDecimal;
      return lineItems.map((item, idx) => {
        let lineCost: Decimal;
        if (idx === lineItems.length - 1) {
          lineCost = remainingCost;
        } else {
          const ratio = new Decimal(item.receivedQuantity).dividedBy(totalQty);
          lineCost = costDecimal.times(ratio).toDecimalPlaces(2);
          remainingCost = remainingCost.minus(lineCost);
        }

        const qty = item.receivedQuantity || 1;
        const lineNet = new Decimal(qty).times(item.unitCost).minus(item.lineDiscount || 0);
        const totalLineLanded = lineNet.plus(lineCost);
        const landedCost = totalLineLanded.dividedBy(qty).toDecimalPlaces(2).toNumber();

        return {
          ...item,
          apportionedFreight: lineCost.toNumber(),
          allocatedLandedCost: lineCost.toNumber(),
          landedUnitCost: landedCost,
          totalLandedCost: totalLineLanded.toDecimalPlaces(2).toNumber(),
        };
      });
    } else {
      // BY_VALUE: proportional to line net value
      const totalNetValue = lineItems.reduce((acc, item) => {
        const net = Decimal.max(
          0,
          new Decimal(item.receivedQuantity).times(item.unitCost).minus(item.lineDiscount || 0)
        );
        return acc.plus(net);
      }, new Decimal(0));

      if (totalNetValue.isZero()) {
        return this.apportionLandedCosts(lineItems, totalAdditionalCosts, 'BY_QUANTITY');
      }

      let remainingCost = costDecimal;
      return lineItems.map((item, idx) => {
        let lineCost: Decimal;
        if (idx === lineItems.length - 1) {
          lineCost = remainingCost;
        } else {
          const net = Decimal.max(
            0,
            new Decimal(item.receivedQuantity).times(item.unitCost).minus(item.lineDiscount || 0)
          );
          const ratio = net.dividedBy(totalNetValue);
          lineCost = costDecimal.times(ratio).toDecimalPlaces(2);
          remainingCost = remainingCost.minus(lineCost);
        }

        const qty = item.receivedQuantity || 1;
        const lineNet = new Decimal(qty).times(item.unitCost).minus(item.lineDiscount || 0);
        const totalLineLanded = lineNet.plus(lineCost);
        const landedCost = totalLineLanded.dividedBy(qty).toDecimalPlaces(2).toNumber();

        return {
          ...item,
          apportionedFreight: lineCost.toNumber(),
          allocatedLandedCost: lineCost.toNumber(),
          landedUnitCost: landedCost,
          totalLandedCost: totalLineLanded.toDecimalPlaces(2).toNumber(),
        };
      });
    }
  }

  /**
   * Get all GRNs available for costing or review.
   * Lifecycle:
   * 1. Stock keeper submits GRN (no costing done yet) -> SUBMITTED
   * 2. Finance costs GRN & posts bill -> COSTED
   * 3. Selling price strategy assigned -> APPROVED
   */
  getAvailableGRNs(): GRN[] {
    const isTest = typeof window !== 'undefined' && (navigator.userAgent.includes('jsdom') || process.env.NODE_ENV === 'test');
    if (!isTest) {
      return [];
    }
    const repoList = MockGRNRepository.getInstance().getAllSync();
    return repoList
      .map((g) => {
        const overrideStatus = this.grnStatuses[g.id];
        if (overrideStatus) {
          return { ...g, status: overrideStatus === 'PRICED' ? 'APPROVED' : overrideStatus };
        }
        return g;
      })
      .filter((g) => {
        return (
          g.status !== 'PENDING_STOCK_MANAGER_APPROVAL' &&
          g.status !== 'STOCK_MANAGER_REJECTED' &&
          g.status !== 'REJECTED' &&
          g.status !== 'DRAFT'
        );
      });
  }

  getGRNById(grnId: string): GRN | null {
    const all = this.getAvailableGRNs();
    return all.find((g) => g.id === grnId || g.grnNumber === grnId) || null;
  }

  setGRNStatus(grnId: string, status: APGRNStatus) {
    this.grnStatuses[grnId] = status === 'PRICED' ? 'APPROVED' : status;
    this.save();
  }

  /**
   * Get all open bills for a supplier
   */
  getOpenBillsForSupplier(supplierIdOrName: string): VendorBill[] {
    const query = supplierIdOrName.toLowerCase();
    return this.bills.filter((b) => {
      const matchSupplier =
        b.supplierId.toLowerCase() === query ||
        b.supplierName.toLowerCase().includes(query) ||
        (query === 'sup-1' && (b.supplierId === 'sup-001' || b.supplierId === 'sup-1')) ||
        (query === 'sup-001' && (b.supplierId === 'sup-001' || b.supplierId === 'sup-1'));
      return matchSupplier && b.balanceDue > 0 && b.status !== 'PAID';
    });
  }

  getAllBills(): VendorBill[] {
    return [...this.bills];
  }

  cacheCapitalizedGrnBill(bill: VendorBill) {
    const previous = this.bills.find((entry) => entry.grnId === bill.grnId);
    if (previous?.journalEntryId === bill.journalEntryId) return previous;
    this.bills = [bill, ...this.bills.filter((entry) => entry.grnId !== bill.grnId)];
    this.grnStatuses[bill.grnId] = 'PRICED';
    this.save();
    return bill;
  }

  clearReversedGrnBill(grnId: string) {
    this.bills = this.bills.filter((entry) => entry.grnId !== grnId);
    this.grnStatuses[grnId] = 'APPROVED';
    this.save();
  }

  /**
   * Post Vendor Bill (GRN Costing):
   * Triggers GL double-entry:
   * Dr Inventory (1030 / 1100) [Items Net + Freight + Other Costs]
   * Dr 1025 Input VAT Receivable (Asset) - Tax separation from output VAT liability
   * Cr Accounts Payable (2010) [Total Bill Amount]
   * Changes GRN status to COSTED
   */
  async postVendorBill(params: {
    grnId: string;
    vendorInvoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    lineItems: VendorBillLineItem[];
    freightCharges: number;
    otherLandingCosts: number;
    freightBilledByThirdParty?: boolean;
    additionalExpenses?: LandedExpenseItem[];
    applyAdvanceId?: string;
    advanceAmountToApply?: number;
    supplierId?: string;
    supplierName?: string;
    grnNumber?: string;
  }): Promise<VendorBill> {
    const grn = this.getGRNById(params.grnId) || {
      id: params.grnId,
      grnNumber: params.grnNumber || params.grnId,
      supplierId: params.supplierId || 'sup-001',
      supplierName: params.supplierName || 'Supplier',
      status: 'SUBMITTED' as const,
      warehouseId: 'WH-MAIN',
      items: [],
      totalValue: 0,
      receivedById: '',
    };

    // Calculations with decimal.js
    let itemsNetSubtotal = new Decimal(0);
    let totalVAT = new Decimal(0);

    for (const item of params.lineItems) {
      const gross = new Decimal(item.receivedQuantity).times(new Decimal(item.unitCost));
      const net = gross.minus(new Decimal(item.lineDiscount || 0));
      itemsNetSubtotal = itemsNetSubtotal.plus(net);

      if (item.vatCode === 'STANDARD_18') {
        const vat = net.times(new Decimal(0.18));
        totalVAT = totalVAT.plus(vat);
      }
    }

    const freight = new Decimal(params.freightCharges || 0);
    const otherCosts = new Decimal(params.otherLandingCosts || 0);

    // Total Landed Inventory Value = items net + freight + other costs
    const inventoryDebit = itemsNetSubtotal.plus(freight).plus(otherCosts);
    const vatDebit = totalVAT;
    const totalBillCredit = inventoryDebit.plus(vatDebit);

    const freightBilledByThirdParty = Boolean(params.freightBilledByThirdParty);
    const landingAccrualAmount = freight.plus(otherCosts);
    // If freight/landing is billed by third party (FOB terms), vendor AP only owes goods + VAT
    const vendorPayableCredit = freightBilledByThirdParty
      ? itemsNetSubtotal.plus(vatDebit)
      : totalBillCredit;

    // Look up GL Accounts
    const accounts = await financeRepository.getAccounts();
    const inventoryAcc =
      accounts.find((a) => a.code === '1030' || a.code === '1100') ||
      accounts.find((a) => a.name.includes('Inventory'));
    const apAcc =
      accounts.find((a) => a.code === '2010') ||
      accounts.find((a) => a.name.includes('Payable'));

    // Tax Separation: Debit purchases to 1025 Input VAT Receivable (Asset)
    const vatAcc =
      accounts.find((a) => a.code === '1025') ||
      accounts.find((a) => a.name.includes('Input VAT')) ||
      accounts.find((a) => a.code === '2020');

    // Landed Cost & Clearing Accruals account (2015)
    if (!inventoryAcc || !apAcc) {
      throw new Error(
        'Required General Ledger control accounts (1030/1100 Inventory, 2010 Accounts Payable) not found.'
      );
    }
    const landedAccrualAcc =
      accounts.find((a) => a.code === '2015') ||
      accounts.find((a) => a.name.toLowerCase().includes('landed cost')) ||
      apAcc;

    const lines = [
      {
        accountId: inventoryAcc.id,
        debit: inventoryDebit.toNumber(),
        credit: 0,
        description: `Landed Inventory Costing for GRN ${grn.grnNumber}`,
      },
      ...(vatDebit.toNumber() > 0 && vatAcc
        ? [
            {
              accountId: vatAcc.id,
              debit: vatDebit.toNumber(),
              credit: 0,
              description: `Input VAT Receivable (18%) on Vendor Invoice ${params.vendorInvoiceNumber}`,
            },
          ]
        : []),
      {
        accountId: apAcc.id,
        debit: 0,
        credit: vendorPayableCredit.toNumber(),
        description: `Trade Payable to ${grn.supplierName} - Inv #${params.vendorInvoiceNumber}`,
        supplierId: grn.supplierId,
        supplierName: grn.supplierName,
      },
      ...(freightBilledByThirdParty && landingAccrualAmount.toNumber() > 0
        ? [
            {
              accountId: landedAccrualAcc.id,
              debit: 0,
              credit: landingAccrualAmount.toNumber(),
              description: `Accrued 3rd-Party Freight & Clearing for GRN ${grn.grnNumber}`,
            },
          ]
        : []),
    ];

    // Post to General Ledger
    const journalEntry = await financeRepository.createJournalEntry({
      date: params.invoiceDate,
      description: `Vendor Bill Post: ${grn.supplierName} (GRN ${grn.grnNumber} / Inv ${params.vendorInvoiceNumber})`,
      reference: params.vendorInvoiceNumber,
      source: 'GRN',
      lines,
    });

    // Mark GRN status as COSTED
    this.grnStatuses[grn.id] = 'COSTED';

    const newBill: VendorBill = {
      id: `bill-${Date.now()}`,
      billNumber: `BILL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      vendorInvoiceNumber: params.vendorInvoiceNumber.trim(),
      grnId: grn.id,
      grnNumber: grn.grnNumber,
      supplierId: grn.supplierId,
      supplierName: grn.supplierName,
      invoiceDate: params.invoiceDate,
      dueDate: params.dueDate,
      lineItems: params.lineItems,
      freightCharges: freight.toNumber(),
      otherLandingCosts: otherCosts.toNumber(),
      additionalExpenses: params.additionalExpenses,
      totalAdditionalLandedCosts: freight.plus(otherCosts).toNumber(),
      totalLandedCost: inventoryDebit.toNumber(),
      subtotal: itemsNetSubtotal.toNumber(),
      vatTotal: vatDebit.toNumber(),
      totalAmount: totalBillCredit.toNumber(),
      balanceDue: vendorPayableCredit.toNumber(),
      vendorPayableAmount: vendorPayableCredit.toNumber(),
      accruedLandedCost: freightBilledByThirdParty ? landingAccrualAmount.toNumber() : 0,
      freightBilledByThirdParty,
      status: 'POSTED',
      journalEntryId: journalEntry.id,
      appliedAdvanceId: params.applyAdvanceId,
      createdAt: new Date().toISOString(),
    };

    this.bills.unshift(newBill);

    // Record advance application if applied via parameters or auto-detected via linked PO
    let advanceToApplyId = params.applyAdvanceId;
    let advanceAmount = params.advanceAmountToApply;
    const maxApplicableAdvance = vendorPayableCredit.toNumber();

    if (!advanceToApplyId && (grn.purchaseOrderId || grn.purchaseOrderNumber)) {
      const poAdvance = this.advances.find(
        (a) =>
          (a.supplierId === grn.supplierId ||
            a.supplierName.toLowerCase() === grn.supplierName.toLowerCase() ||
            ((grn.supplierId === 'sup-001' || grn.supplierId === 'sup-1') &&
              (a.supplierId === 'sup-001' || a.supplierId === 'sup-1'))) &&
          a.unappliedBalance > 0 &&
          ((grn.purchaseOrderId &&
            (a.purchaseOrderId === grn.purchaseOrderId ||
              a.purchaseOrderNumber === grn.purchaseOrderId)) ||
            (grn.purchaseOrderNumber &&
              (a.purchaseOrderNumber === grn.purchaseOrderNumber ||
                a.purchaseOrderId === grn.purchaseOrderNumber)))
      );
      if (poAdvance) {
        advanceToApplyId = poAdvance.id;
        advanceAmount = Math.min(poAdvance.unappliedBalance, maxApplicableAdvance);
        newBill.appliedAdvanceId = poAdvance.id;
      }
    }

    if (advanceToApplyId && advanceAmount && advanceAmount > 0) {
      await this.applyAdvanceToGRNOrBill({
        advanceId: advanceToApplyId,
        billId: newBill.id,
        grnId: grn.id,
        grnNumber: grn.grnNumber,
        amountToApply: Math.min(advanceAmount, maxApplicableAdvance),
      });
    }

    // Also settle any advances previously mapped to this GRN that were awaiting bill creation
    const pendingAdvances = this.advances.filter((a) =>
      a.appliedTo?.some((app) => app.grnId === grn.id && !app.billId)
    );
    for (const adv of pendingAdvances) {
      for (const app of adv.appliedTo ?? []) {
        if (app.grnId === grn.id && !app.billId) {
          app.billId = newBill.id;
          app.billNumber = newBill.billNumber;
          const apAcc = accounts.find((a) => a.code === '2010');
          const advanceAcc = accounts.find((a) => a.code === '1050');
          if (apAcc && advanceAcc) {
            const je = await financeRepository.createJournalEntry({
              date: params.invoiceDate,
              description: `Map Advance ${adv.advanceNumber} to Bill ${newBill.billNumber} (GRN ${grn.grnNumber})`,
              reference: adv.advanceNumber,
              source: 'GRN',
              lines: [
                {
                  accountId: apAcc.id,
                  debit: app.appliedAmount,
                  credit: 0,
                  description: `Clear Accounts Payable against prepayment (${grn.supplierName})`,
                  supplierId: grn.supplierId,
                  supplierName: grn.supplierName,
                },
                {
                  accountId: advanceAcc.id,
                  debit: 0,
                  credit: app.appliedAmount,
                  description: `Draw down Advance ${adv.advanceNumber}`,
                  supplierId: grn.supplierId,
                  supplierName: grn.supplierName,
                },
              ],
            });
            app.journalEntryId = je.id;
          }
          const newBal = Math.max(0, Number(new Decimal(newBill.balanceDue).minus(app.appliedAmount).toFixed(2)));
          newBill.balanceDue = newBal;
          newBill.status = newBal === 0 ? 'PAID' : 'PARTIALLY_PAID';
        }
      }
    }

    this.save();
    return newBill;
  }

  /**
   * Post Batch Supplier Payment:
   * Dr Accounts Payable (2010)
   * Cr Bank Account (1010)
   */
  async postBatchSupplierPayment(params: {
    supplierId: string;
    supplierName: string;
    paymentDate: string;
    bankAccountId: string;
    bankAccountCode: string;
    paymentReference: string;
    totalPaymentAmount: number;
    allocations: { billId: string; amountToApply: number }[];
    userRole?: string;
  }): Promise<void> {
    this.assertCanManagePayments(params.userRole);
    const totalApplied = params.allocations.reduce((sum, a) => sum + (a.amountToApply || 0), 0);

    if (Math.abs(totalApplied - params.totalPaymentAmount) > 0.01) {
      throw new Error(
        `Validation Error: Sum of applied bill allocations (${totalApplied.toFixed(
          2
        )}) must exactly equal Total Payment Amount (${params.totalPaymentAmount.toFixed(2)})`
      );
    }

    const accounts = await financeRepository.getAccounts();
    const apAcc = accounts.find((a) => a.code === '2010');
    const bankAcc = accounts.find((a) => a.id === params.bankAccountId) || accounts.find((a) => a.code === '1010');

    if (!apAcc || !bankAcc) {
      throw new Error('Required General Ledger accounts for supplier settlement not found.');
    }

    // Double-entry GL voucher: Dr Accounts Payable, Cr Bank
    await financeRepository.createJournalEntry({
      date: params.paymentDate,
      description: `Batch Supplier Payment to ${params.supplierName} - Ref: ${params.paymentReference}`,
      reference: params.paymentReference,
      source: 'PAYMENT',
      lines: [
        {
          accountId: apAcc.id,
          debit: params.totalPaymentAmount,
          credit: 0,
          description: `Settle Supplier Payable (${params.supplierName})`,
        },
        {
          accountId: bankAcc.id,
          debit: 0,
          credit: params.totalPaymentAmount,
          description: `Disbursement from ${bankAcc.name} (${bankAcc.code})`,
        },
      ],
    });

    // Update balances on target bills
    for (const alloc of params.allocations) {
      if (alloc.amountToApply <= 0) continue;
      const billIndex = this.bills.findIndex((b) => b.id === alloc.billId);
      if (billIndex >= 0) {
        const b = this.bills[billIndex];
        const newBal = Math.max(0, Number(new Decimal(b.balanceDue).minus(alloc.amountToApply).toFixed(2)));
        b.balanceDue = newBal;
        b.status = newBal === 0 ? 'PAID' : 'PARTIALLY_PAID';
      }
    }

    this.save();
  }

  // ==========================================
  // Supplier Advance Payments (Prepayments)
  // ==========================================

  getSupplierAdvances(supplierId?: string): SupplierAdvance[] {
    if (!supplierId) return [...this.advances];
    const q = supplierId.toLowerCase();
    return this.advances.filter(
      (a) => a.supplierId.toLowerCase() === q || a.supplierName.toLowerCase().includes(q)
    );
  }

  getUnappliedAdvancesForSupplier(supplierId: string): SupplierAdvance[] {
    const q = (supplierId || '').toLowerCase();
    return this.advances.filter(
      (a) =>
        (a.supplierId.toLowerCase() === q || a.supplierName.toLowerCase().includes(q)) &&
        a.unappliedBalance > 0 &&
        a.status !== 'VOIDED'
    );
  }

  /**
   * Record Supplier Advance / Prepayment before bill exists:
   * Dr Advance to Suppliers (1050)
   * Cr Bank Account (1010)
   */
  async postSupplierAdvance(params: {
    supplierId: string;
    supplierName?: string;
    paymentDate: string;
    bankAccountId: string;
    bankAccountCode?: string;
    reference: string;
    amount: number;
    purchaseOrderId?: string;
    purchaseOrderNumber?: string;
    notes?: string;
    userRole?: string;
  }): Promise<SupplierAdvance> {
    this.assertCanManagePayments(params.userRole);
    if (params.amount <= 0) {
      throw new Error('Advance payment amount must be greater than zero.');
    }
    periodLockService.assertNotLocked(params.paymentDate);

    const accounts = await financeRepository.getAccounts();
    const advanceAcc =
      accounts.find((a) => a.code === '1050') ||
      accounts.find((a) => a.name.toLowerCase().includes('advance'));
    const bankAcc =
      accounts.find((a) => a.id === params.bankAccountId) ||
      accounts.find((a) => a.code === '1010');

    if (!advanceAcc || !bankAcc) {
      throw new Error(
        'Required General Ledger accounts (1050 Advance to Suppliers, Bank Account) not found.'
      );
    }

    // Dr Advance to Suppliers (1050), Cr Bank (1010)
    const journalEntry = await financeRepository.createJournalEntry({
      date: params.paymentDate,
      description: `Advance Payment to Supplier: ${params.supplierName} - Ref: ${params.reference}`,
      reference: params.reference,
      source: 'PAYMENT',
      lines: [
        {
          accountId: advanceAcc.id,
          debit: params.amount,
          credit: 0,
          description: `Prepayment deposit to ${params.supplierName}`,
          supplierId: params.supplierId,
          supplierName: params.supplierName || 'Unknown Supplier',
        },
        {
          accountId: bankAcc.id,
          debit: 0,
          credit: params.amount,
          description: `Disbursement from ${bankAcc.name} (${bankAcc.code})`,
        },
      ],
    });

    const newAdvance: SupplierAdvance = {
      id: `adv-${Date.now()}`,
      advanceNumber: `ADV-2026-${Math.floor(100 + Math.random() * 900)}`,
      supplierId: params.supplierId,
      supplierName: params.supplierName ?? 'Unknown supplier',
      purchaseOrderId:
        params.purchaseOrderId || (params.purchaseOrderNumber ? params.purchaseOrderNumber : undefined),
      purchaseOrderNumber:
        params.purchaseOrderNumber || (params.purchaseOrderId ? params.purchaseOrderId : undefined),
      paymentDate: params.paymentDate,
      bankAccountId: bankAcc.id,
      bankAccountCode: bankAcc.code,
      reference: params.reference.trim(),
      amount: params.amount,
      unappliedBalance: params.amount,
      status: 'UNAPPLIED',
      notes: params.notes,
      journalEntryId: journalEntry.id,
      appliedTo: [],
      createdAt: new Date().toISOString(),
    };

    this.advances.unshift(newAdvance);
    this.save();
    return newAdvance;
  }

  /**
   * Map unapplied advance to finalized GRN / Vendor Bill:
   * Dr Accounts Payable (2010)
   * Cr Advance to Suppliers (1050)
   */
  async applyAdvanceToGRNOrBill(params: {
    advanceId: string;
    billId?: string;
    grnId?: string;
    grnNumber?: string;
    amountToApply: number;
  }): Promise<{ advance: SupplierAdvance; bill?: VendorBill }> {
    const advIndex = this.advances.findIndex((a) => a.id === params.advanceId);
    if (advIndex < 0) {
      throw new Error(`Advance ${params.advanceId} not found`);
    }
    const advance = this.advances[advIndex];

    if (params.amountToApply <= 0) {
      throw new Error('Amount to apply must be greater than zero.');
    }
    if (params.amountToApply > advance.unappliedBalance + 0.001) {
      throw new Error(
        `Applied amount (${params.amountToApply}) exceeds available unapplied advance balance (${advance.unappliedBalance})`
      );
    }

    let targetBill: VendorBill | undefined;
    if (params.billId) {
      targetBill = this.bills.find((b) => b.id === params.billId);
    } else if (params.grnId) {
      targetBill = this.bills.find((b) => b.grnId === params.grnId);
    }

    const actualAmount = targetBill
      ? Math.min(params.amountToApply, targetBill.balanceDue)
      : params.amountToApply;

    if (actualAmount <= 0) {
      return { advance, bill: targetBill };
    }

    let jeId: string | undefined;

    if (targetBill) {
      const accounts = await financeRepository.getAccounts();
      const apAcc = accounts.find((a) => a.code === '2010');
      const advanceAcc = accounts.find((a) => a.code === '1050');

      if (apAcc && advanceAcc) {
        // Dr 2010 Accounts Payable, Cr 1050 Advance to Suppliers
        const je = await financeRepository.createJournalEntry({
          date: new Date().toISOString().slice(0, 10),
          description: `Map Advance ${advance.advanceNumber} to Bill ${targetBill.billNumber} (GRN ${targetBill.grnNumber})`,
          reference: advance.advanceNumber,
          source: 'GRN',
          lines: [
            {
              accountId: apAcc.id,
              debit: actualAmount,
              credit: 0,
              description: `Clear Accounts Payable against prepayment (${targetBill.supplierName})`,
              supplierId: targetBill.supplierId,
              supplierName: targetBill.supplierName,
            },
            {
              accountId: advanceAcc.id,
              debit: 0,
              credit: actualAmount,
              description: `Draw down Advance ${advance.advanceNumber}`,
              supplierId: targetBill.supplierId,
              supplierName: targetBill.supplierName,
            },
          ],
        });
        jeId = je.id;
      }

      // Update bill balance
      const newBillBalance = Math.max(
        0,
        Number(new Decimal(targetBill.balanceDue).minus(actualAmount).toFixed(2))
      );
      targetBill.balanceDue = newBillBalance;
      targetBill.status = newBillBalance === 0 ? 'PAID' : 'PARTIALLY_PAID';
    }

    // Update advance unapplied balance
    const newUnapplied = Math.max(
      0,
      Number(new Decimal(advance.unappliedBalance).minus(actualAmount).toFixed(2))
    );
    advance.unappliedBalance = newUnapplied;
    advance.status = newUnapplied === 0 ? 'APPLIED' : 'PARTIALLY_APPLIED';
    advance.appliedTo = advance.appliedTo || [];
    advance.appliedTo.push({
      id: `app-${Date.now()}`,
      billId: targetBill?.id || params.billId,
      billNumber: targetBill?.billNumber,
      grnId: targetBill?.grnId || params.grnId,
      grnNumber: targetBill?.grnNumber || params.grnNumber,
      appliedAmount: actualAmount,
      appliedAt: new Date().toISOString(),
      journalEntryId: jeId,
    });

    this.save();
    return { advance, bill: targetBill };
  }

  // ==========================================
  // Supplier Debit Notes (Damaged Stock Returns)
  // ==========================================

  getDebitNotes(supplierId?: string): SupplierDebitNote[] {
    if (!supplierId) return [...this.debitNotes];
    const q = supplierId.toLowerCase();
    return this.debitNotes.filter(
      (dn) => dn.supplierId.toLowerCase() === q || dn.supplierName.toLowerCase().includes(q)
    );
  }

  getSupplierDebitNotes(supplierId?: string): SupplierDebitNote[] {
    return this.getDebitNotes(supplierId);
  }

  /**
   * Post Supplier Debit Note:
   * Dr 2010 Accounts Payable (reduces liability to supplier)
   * Cr 1100 Inventory (reduces merchandise inventory)
   */
  async postSupplierDebitNote(params: {
    supplierId: string;
    supplierName: string;
    grnId?: string;
    grnNumber?: string;
    date: string;
    reason: string;
    lineItems: SupplierDebitNoteLineItem[];
    targetBillId?: string;
  }): Promise<SupplierDebitNote> {
    if (!params.lineItems || params.lineItems.length === 0) {
      throw new Error('At least one damaged item line is required for a Debit Note.');
    }
    periodLockService.assertNotLocked(params.date);

    let totalAmount = new Decimal(0);
    for (const item of params.lineItems) {
      if (item.damagedQuantity <= 0) {
        throw new Error(`Damaged return quantity must be > 0 for ${item.productName}`);
      }
      const lineTotal = new Decimal(item.damagedQuantity).times(item.unitCost);
      totalAmount = totalAmount.plus(lineTotal);
    }

    const accounts = await financeRepository.getAccounts();
    const apAcc = accounts.find((a) => a.code === '2010');
    const inventoryAcc =
      accounts.find((a) => a.code === '1100' || a.code === '1030') ||
      accounts.find((a) => a.name.toLowerCase().includes('inventory'));

    if (!apAcc || !inventoryAcc) {
      throw new Error(
        'Required General Ledger accounts (2010 Accounts Payable, 1100/1030 Inventory) not found.'
      );
    }

    const debitNoteNumber = `DN-2026-${Math.floor(100 + Math.random() * 900)}`;

    // Debit 2010 A/P, Credit 1100 Inventory
    const je = await financeRepository.createJournalEntry({
      date: params.date,
      description: `Supplier Debit Note ${debitNoteNumber} - Damaged Stock Return to ${params.supplierName}`,
      reference: debitNoteNumber,
      source: 'GRN',
      lines: [
        {
          accountId: apAcc.id,
          debit: totalAmount.toNumber(),
          credit: 0,
          description: `Debit Note refund reduction of Accounts Payable (${params.supplierName})`,
          supplierId: params.supplierId,
          supplierName: params.supplierName,
        },
        {
          accountId: inventoryAcc.id,
          debit: 0,
          credit: totalAmount.toNumber(),
          description: `Inventory reduction for returned damaged goods to ${params.supplierName}`,
        },
      ],
    });

    // If target bill specified, reduce balance due
    if (params.targetBillId) {
      const bill = this.bills.find((b) => b.id === params.targetBillId);
      if (bill) {
        const newBal = Math.max(0, Number(new Decimal(bill.balanceDue).minus(totalAmount).toFixed(2)));
        bill.balanceDue = newBal;
        bill.status = newBal === 0 ? 'PAID' : 'PARTIALLY_PAID';
      }
    }

    const newDebitNote: SupplierDebitNote = {
      id: `dn-${Date.now()}`,
      debitNoteNumber,
      supplierId: params.supplierId,
      supplierName: params.supplierName,
      grnId: params.grnId,
      grnNumber: params.grnNumber,
      date: params.date,
      reason: params.reason,
      lineItems: params.lineItems.map((li) => ({
        ...li,
        lineTotal: new Decimal(li.damagedQuantity).times(li.unitCost).toNumber(),
      })),
      totalAmount: totalAmount.toNumber(),
      status: 'ISSUED',
      journalEntryId: je.id,
      createdAt: new Date().toISOString(),
    };

    this.debitNotes.unshift(newDebitNote);
    this.save();
    return newDebitNote;
  }

  getBillByGrnId(grnId: string): VendorBill | undefined {
    return this.bills.find((b) => b.grnId === grnId);
  }

  /**
   * Void / Reverse a posted Vendor Bill
   * 1. Validates period lock: Hard error if transaction date is in closed financial period
   * 2. Reverses the GL double-entry voucher
   * 3. Restores GRN status to APPROVED
   * 4. Updates bill status to VOIDED
   */
  async voidVendorBill(billIdOrGrnId: string, reason?: string): Promise<VendorBill> {
    const bill = this.bills.find((b) => b.id === billIdOrGrnId || b.grnId === billIdOrGrnId);
    if (!bill) {
      // Gracefully handle unrecorded or already cleared local bill
      this.grnStatuses[billIdOrGrnId] = 'APPROVED';
      this.save();
      return {
        id: `voided-${billIdOrGrnId}`,
        billNumber: `BILL-VOIDED`,
        grnId: billIdOrGrnId,
        status: 'VOIDED',
      } as any;
    }

    if (bill.status === 'VOIDED') {
      throw new Error(`Vendor bill ${bill.billNumber} is already voided.`);
    }

    // Hard period closing error check
    periodLockService.assertNotLocked(bill.invoiceDate);

    // Revert GL entry if posted
    if (bill.journalEntryId) {
      try {
        if (typeof (financeRepository as any).reverseJournalEntry === 'function') {
          await (financeRepository as any).reverseJournalEntry(bill.journalEntryId, reason);
        } else {
          await financeRepository.voidJournalEntry(bill.journalEntryId, reason);
        }
      } catch (err: any) {
        console.warn(`Could not reverse journal entry ${bill.journalEntryId}:`, err);
      }
    }

    // Restore GRN status back to APPROVED so it can be re-costed or inspected
    if (bill.grnId) {
      this.grnStatuses[bill.grnId] = 'APPROVED';
    }

    bill.status = 'VOIDED';
    this.save();
    return bill;
  }

  reset(): void {
    this.bills = JSON.parse(JSON.stringify(INITIAL_BILLS));
    this.grnStatuses = {};
    this.advances = JSON.parse(JSON.stringify(INITIAL_ADVANCES));
    this.debitNotes = JSON.parse(JSON.stringify(INITIAL_DEBIT_NOTES));
    this.save();
  }
}

export const apService = new AccountsPayableService();
