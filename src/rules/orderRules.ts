import { OrderStatus } from '../types/order';
import { Customer } from '../types/customer';
import { Product } from '../types/product';
import { UserRole } from '../types/auth';
import { evaluateCredit } from './creditRules';
import { getMaxAllowedDiscount, normalizeCustomerLoyaltyLevel } from './discountRules';

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ['SUBMITTED', 'PENDING_APPROVAL', 'SPECIAL_APPROVAL', 'CANCELLED'],
  PREPARED: ['PENDING_APPROVAL', 'APPROVED', 'CANCELLED'],
  SUBMITTED: ['PENDING_APPROVAL', 'SPECIAL_APPROVAL', 'APPROVED', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'SPECIAL_APPROVAL', 'CANCELLED'],
  SPECIAL_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PICKING', 'PARTIALLY_ISSUED', 'ISSUED', 'PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED', 'CANCELLED'],
  PICKING: ['PARTIALLY_ISSUED', 'ISSUED', 'PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED', 'CANCELLED'],
  PARTIALLY_ISSUED: ['ISSUED', 'PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED'],
  ISSUED: ['PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED'],
  PARTIALLY_INVOICED: ['PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED'],
  INVOICED: ['PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED'],
  DISPATCHED: ['PARTIALLY_INVOICED', 'INVOICED', 'DISPATCHED', 'DELIVERED', 'CLOSED'],
  DELIVERED: ['PARTIALLY_INVOICED', 'INVOICED', 'DELIVERED', 'CLOSED'],
  REJECTED: [],
  CANCELLED: [],
  CLOSED: [],
};

/**
 * Checks whether transitioning from currentStatus to nextStatus is valid according to
 * the strict sales order state machine.
 */
export function isValidOrderTransition(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus
): boolean {
  if (currentStatus === nextStatus) return true;
  const allowed = VALID_ORDER_TRANSITIONS[currentStatus] || [];
  return allowed.includes(nextStatus);
}

/**
 * Orders can only be cancelled before fulfillment issuing / invoicing begins.
 */
export function canCancelOrder(status: OrderStatus): boolean {
  const cancellableStatuses: OrderStatus[] = [
    'DRAFT',
    'SUBMITTED',
    'PENDING_APPROVAL',
    'SPECIAL_APPROVAL',
    'APPROVED',
    'PICKING',
  ];
  return cancellableStatuses.includes(status);
}

export interface OrderEvaluationInput {
  customer: Customer;
  items: Array<{
    productId: string;
    productNameSnapshot?: string;
    unitPriceSnapshot: number;
    orderedQuantity: number;
    discountPercentage: number;
    taxPercentage?: number;
    product?: Product;
  }>;
  requestedCreditDays: number;
  additionalDiscountPercentage?: number;
  userRole?: UserRole;
  standardCreditDays?: number;
  standardCreditLimit?: number;
}

export interface OrderEvaluationResult {
  isSpecialApproval: boolean;
  specialApprovalReasons: string[];
  targetApproverRole: 'SALES_MANAGER' | 'MANAGER' | 'DIRECTOR';
  creditDaysBreached: boolean;
  creditLimitBreached: boolean;
  discountBreached: boolean;
  loyaltyDiscountBreached: boolean;
  productDiscountBreached: boolean;
  loyaltyDiscountLimit: number;
  projectedOutstanding: number;
  availableCredit: number;
  subtotal: number;
  discountAmount: number;
  additionalDiscountAmount: number;
  taxAmount: number;
  totalAmount: number;
}

/**
 * Evaluates whether an order constitutes a Standard Order or a Special Order
 * in accordance with Sections 17 & 18.
 *
 * Standard Order criteria:
 * - discount <= rep limit (5%) on all items
 * - AND requested credit days <= customer credit days
 * - AND total customer outstanding + order total <= customer credit limit.
 * Routes to SALES_MANAGER (PENDING_APPROVAL).
 *
 * Special Order criteria:
 * - discount > rep limit (5%) OR requested credit days > customer credit days OR credit limit breached.
 * - Routes to SALES_MANAGER, MANAGER, or DIRECTOR based on severity.
 */
export function evaluateOrderApproval(
  input: OrderEvaluationInput
): OrderEvaluationResult {
  const {
    customer,
    items,
    requestedCreditDays,
    additionalDiscountPercentage = 0,
    userRole = 'SALES_REP',
    standardCreditDays = 30,
    standardCreditLimit = 500000,
  } = input;
  const reasons: string[] = [];
  const isManagerOrDirector = userRole === 'DIRECTOR' || userRole === 'MANAGER';
  const safeAdditionalOrderDiscount = Math.max(0, Math.min(100, Number(additionalDiscountPercentage) || 0));
  const loyaltyLevel = normalizeCustomerLoyaltyLevel(customer);
  const permittedLevelsLabel =
    loyaltyLevel === 'NEW'
      ? 'Discount Level 1'
      : loyaltyLevel === 'PREMIUM'
        ? 'Discount Levels 1–2'
        : 'Discount Levels 1–3';

  let subtotal = 0;
  let itemDiscountAmount = 0;
  let taxAmount = 0;
  let loyaltyDiscountLimit = 0;
  let loyaltyDiscountBreached = false;
  let productDiscountBreached = false;
  let hasDirectorDiscount = false;
  let hasManagerDiscount = false;

  // 1. Evaluate Line Items & the two Discount Special Approval Scenarios (Scenarios 3 & 4)
  for (const item of items) {
    const safeQty = Math.max(0, item.orderedQuantity);
    const lineSubtotal = Number((item.unitPriceSnapshot * safeQty).toFixed(2));
    const lineDiscount = Number(((lineSubtotal * item.discountPercentage) / 100).toFixed(2));
    const netLineAfterItemDiscount = lineSubtotal - lineDiscount;
    const netLineAfterOrderDiscount = Number(
      (netLineAfterItemDiscount * (1 - safeAdditionalOrderDiscount / 100)).toFixed(2),
    );
    const taxRate =
      item.taxPercentage !== undefined
        ? item.taxPercentage
        : (item.product?.pricing?.taxRatePercentage ?? 18);
    const lineTax = Number(((netLineAfterOrderDiscount * taxRate) / 100).toFixed(2));

    subtotal += lineSubtotal;
    itemDiscountAmount += lineDiscount;
    taxAmount += lineTax;

    const itemName = item.productNameSnapshot || item.productId;
    const allowedProductDiscount = item.product
      ? getMaxAllowedDiscount(item.product, customer)
      : 0;
    loyaltyDiscountLimit = Math.max(loyaltyDiscountLimit, allowedProductDiscount);

    // Scenario 3: Product Discount Exceeds Loyalty-Level Eligibility (DB-driven)
    if (item.discountPercentage > allowedProductDiscount) {
      loyaltyDiscountBreached = true;
      if (!isManagerOrDirector) {
        reasons.push(
          `Loyalty Discount Exceeded: "${itemName}" discount (${item.discountPercentage}%) exceeds ${loyaltyLevel} customer's permitted ${permittedLevelsLabel} allowance (${allowedProductDiscount}%).`,
        );
      }
      hasManagerDiscount = true;
    }

    // Scenario 4: Final Effective Discount Exceeds Allowed Product Discount
    const effectiveFinalDiscount = Number(
      (
        100 *
        (1 - (1 - item.discountPercentage / 100) * (1 - safeAdditionalOrderDiscount / 100))
      ).toFixed(2),
    );

    if (
      effectiveFinalDiscount > allowedProductDiscount &&
      (safeAdditionalOrderDiscount > 0 || item.discountPercentage <= allowedProductDiscount)
    ) {
      productDiscountBreached = true;
      if (!isManagerOrDirector) {
        reasons.push(
          `Allowed Product Discount Exceeded: "${itemName}" final effective discount (${effectiveFinalDiscount}%) exceeds allowed product discount (${allowedProductDiscount}%).`,
        );
      }
      if (effectiveFinalDiscount > 15) {
        hasDirectorDiscount = true;
      } else {
        hasManagerDiscount = true;
      }
    }
  }

  subtotal = Number(subtotal.toFixed(2));
  itemDiscountAmount = Number(itemDiscountAmount.toFixed(2));
  const netAfterItemDiscounts = Number((subtotal - itemDiscountAmount).toFixed(2));
  const additionalDiscountAmount = Number(
    ((netAfterItemDiscounts * safeAdditionalOrderDiscount) / 100).toFixed(2),
  );
  const discountAmount = Number((itemDiscountAmount + additionalDiscountAmount).toFixed(2));
  taxAmount = Number(taxAmount.toFixed(2));
  const totalAmount = Number((subtotal - discountAmount + taxAmount).toFixed(2));
  const discountBreached = loyaltyDiscountBreached || productDiscountBreached;

  // 2. Evaluate Credit Limits & Days (Scenarios 1 & 2) using dynamic system defaults
  const customerCreditLimit = customer.commercialTerms?.creditLimit ?? standardCreditLimit;
  const customerCreditDays = customer.commercialTerms?.creditDays ?? standardCreditDays;
  const customerTotalOutstanding = customer.financials?.totalOutstanding ?? 0;
  const availableCredit = Number((customerCreditLimit - customerTotalOutstanding).toFixed(2));

  const creditEval = evaluateCredit({
    requestedCreditDays,
    allowedCreditDays: customerCreditDays,
    orderTotalAmount: totalAmount,
    customerCreditLimit,
    customerTotalOutstanding,
  });

  // Scenario 2: Credit Days Exceeded
  if (creditEval.creditDaysBreached && !isManagerOrDirector) {
    reasons.push(
      `Credit Days Exceeded: Requested credit period (${requestedCreditDays} days) exceeds customer's assigned credit days (${customerCreditDays} days).`,
    );
  }

  // Scenario 1: Customer Credit Limit Exceeded
  const projectedOutstanding = Number((customerTotalOutstanding + totalAmount).toFixed(2));
  if (creditEval.creditLimitBreached && !isManagerOrDirector) {
    const excess = Number((projectedOutstanding - customerCreditLimit).toFixed(2));
    reasons.push(
      `Customer Credit Limit Exceeded: Existing outstanding (LKR ${customerTotalOutstanding.toLocaleString()}) + current order total (LKR ${totalAmount.toLocaleString()}) = LKR ${projectedOutstanding.toLocaleString()}, exceeding credit limit (LKR ${customerCreditLimit.toLocaleString()}) by LKR ${excess.toLocaleString()}.`,
    );
  }

  // Rule 5: Directors and Managers do not require Special Approval
  const isSpecialApproval =
    !isManagerOrDirector &&
    (discountBreached || creditEval.creditDaysBreached || creditEval.creditLimitBreached);

  // 3. Determine Approver Role Tier
  let targetApproverRole: 'SALES_MANAGER' | 'MANAGER' | 'DIRECTOR' = 'SALES_MANAGER';

  if (isManagerOrDirector) {
    targetApproverRole = userRole as 'MANAGER' | 'DIRECTOR';
  } else if (isSpecialApproval) {
    if (userRole === 'SALES_MANAGER') {
      targetApproverRole = hasDirectorDiscount ? 'DIRECTOR' : 'MANAGER';
    } else {
      targetApproverRole = 'SALES_MANAGER';
    }
  }

  return {
    isSpecialApproval,
    specialApprovalReasons: reasons,
    targetApproverRole,
    creditDaysBreached: creditEval.creditDaysBreached,
    creditLimitBreached: creditEval.creditLimitBreached,
    discountBreached,
    loyaltyDiscountBreached,
    productDiscountBreached,
    loyaltyDiscountLimit,
    projectedOutstanding,
    availableCredit,
    subtotal,
    discountAmount,
    additionalDiscountAmount,
    taxAmount,
    totalAmount,
  };
}

/**
 * Checks whether an actor with userRole can directly approve an order given its targetApproverRole
 * and whether it is a special scenario.
 */
export function canApproveOrder(
  userRole: UserRole,
  targetApproverRole: 'AREA_MANAGER' | 'SALES_MANAGER' | 'MANAGER' | 'DIRECTOR' | string,
  isSpecialApproval: boolean
): boolean {
  if (userRole === 'DIRECTOR') return true;

  if (userRole === 'MANAGER') {
    return targetApproverRole === 'MANAGER' || targetApproverRole === 'SALES_MANAGER' || targetApproverRole === 'AREA_MANAGER';
  }

  if (userRole === 'SALES_MANAGER') {
    // Sales Manager can approve standard orders or special orders within Sales Manager authority, or Area Manager orders
    return !isSpecialApproval || targetApproverRole === 'SALES_MANAGER' || targetApproverRole === 'AREA_MANAGER';
  }

  if (userRole === 'AREA_MANAGER') {
    // Area Manager can approve standard orders within territory when assigned as approver
    return !isSpecialApproval && targetApproverRole === 'AREA_MANAGER';
  }

  return false;
}

/**
 * Checks whether an actor can escalate an order to a higher tier.
 */
export function canEscalateOrder(userRole: UserRole): boolean {
  return userRole === 'AREA_MANAGER' || userRole === 'SALES_MANAGER' || userRole === 'MANAGER';
}

/**
 * Returns permissible escalation target roles for a given actor role.
 */
export function getAllowedEscalationTargets(
  userRole: UserRole
): ('SALES_MANAGER' | 'MANAGER' | 'DIRECTOR')[] {
  if (userRole === 'AREA_MANAGER') {
    return ['SALES_MANAGER', 'MANAGER'];
  }
  if (userRole === 'SALES_MANAGER') {
    return ['MANAGER', 'DIRECTOR'];
  }
  if (userRole === 'MANAGER') {
    return ['DIRECTOR'];
  }
  return [];
}

/**
 * Generates an enterprise-standard Sales Order ID.
 * Format: ODR-{AREA_FIRST_TWO_LETTERS}-{SALES_REP_FIRST_TWO_LETTERS}-{SEQUENCE_NUMBER}
 * Example: ODR-CO-RA-0001
 * Preserves backwards compatibility and ensures uppercase 2-letter tokens with 4-digit zero-padding.
 */
export function generateOrderNumber(
  areaName?: string,
  repName?: string,
  sequenceNumber: number = 1
): string {
  const areaPart = (areaName || 'Colombo')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 2)
    .toUpperCase()
    .padEnd(2, 'X');

  const repPart = (repName || 'SalesRep')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 2)
    .toUpperCase()
    .padEnd(2, 'X');

  const seqPart = String(Math.max(1, sequenceNumber)).padStart(4, '0');

  return `ODR-${areaPart}-${repPart}-${seqPart}`;
}

