import { BaseEntity } from './common';
import { UserRole } from './auth';
import type { GRNStatus } from './inventory';

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'PENDING_VERIFICATION'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'SENT_TO_SUPPLIER'
  | 'PARTIALLY_RECEIVED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discountValue?: number;
  taxRate: number; // e.g. 18 for 18% VAT
  taxAmount: number;
  total: number;
  receivedQuantity?: number;
  notes?: string;
}

export interface PurchaseOrder extends BaseEntity {
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  supplierContactPerson?: string;
  supplierEmail?: string;
  supplierPhone?: string;
  supplierAddress?: string;
  supplierVatNumber?: string;
  orderDate: string;
  expectedDeliveryDate: string;
  paymentTerms: string;
  currency: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  itemCount?: number;
  subtotal: number;
  totalDiscount: number;
  taxTotal: number;
  shippingCharges: number;
  otherCharges: number;
  grandTotal: number;
  notes?: string;
  deliveryInstructions?: string;
  createdBy: string;
  createdByName: string;
  createdByRole?: UserRole;
  approvalRequestId?: string;
  purchasingManagerApproval?: {
    approvedById: string;
    approvedByName: string;
    approvedAt: string;
    remarks?: string;
  };
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  sentAt?: string;
  grn?: { id: string; grnNumber: string; status: GRNStatus };
}

export interface CreatePurchaseOrderDTO {
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  supplierContactPerson?: string;
  supplierEmail?: string;
  supplierPhone?: string;
  supplierAddress?: string;
  supplierVatNumber?: string;
  orderDate: string;
  expectedDeliveryDate: string;
  paymentTerms: string;
  currency?: string;
  items: Array<{
    productId: string;
    productCode: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    discountPercent?: number;
    taxRate?: number;
    notes?: string;
  }>;
  shippingCharges?: number;
  otherCharges?: number;
  notes?: string;
  deliveryInstructions?: string;
  submitForApproval?: boolean;
}

export interface PurchaseOrderFilter {
  status?: PurchaseOrderStatus | 'ALL';
  supplierId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export type SupplierReturnStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED';

export type SupplierReturnReason =
  | 'DEFECTIVE_DAMAGED'
  | 'SPECIFICATION_MISMATCH'
  | 'EXCESS_DELIVERY'
  | 'QUALITY_REJECTION'
  | 'INCORRECT_ITEM';

export interface SupplierReturnItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  returnedQuantity: number;
  unitCost: number;
  lineTotal: number;
  reason: string;
  barcode?: string;
  selectedBarcodes?: string[];
  serialNumbers?: string[];
}

export interface SupplierReturn extends BaseEntity {
  returnNumber: string;
  supplierId: string;
  supplierName: string;
  supplierCode?: string;
  originalPoId?: string;
  originalPoNumber?: string;
  grnId?: string;
  grnNumber?: string;
  returnDate: string;
  reasonCategory: SupplierReturnReason;
  reasonDescription: string;
  items: SupplierReturnItem[];
  totalAmount: number;
  status: SupplierReturnStatus;
  warehouseId: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  // Link to Finance AP Debit Note (BR-08)
  linkedDebitNoteId?: string;
  linkedDebitNoteNumber?: string;
}

export interface CreateSupplierReturnDTO {
  supplierId: string;
  supplierName: string;
  supplierCode?: string;
  originalPoId?: string;
  originalPoNumber?: string;
  grnId?: string;
  grnNumber?: string;
  returnDate?: string;
  reasonCategory: SupplierReturnReason;
  reasonDescription: string;
  warehouseId?: string;
  items: Array<{
    productId: string;
    productCode: string;
    productName: string;
    returnedQuantity: number;
    unitCost: number;
    reason?: string;
    barcode?: string;
    selectedBarcodes?: string[];
    serialNumbers?: string[];
  }>;
  autoApprove?: boolean;
}

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs.' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
];

