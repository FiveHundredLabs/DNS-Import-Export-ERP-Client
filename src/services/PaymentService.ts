import { IPaymentRepository } from '../repositories/IPaymentRepository';
import { MockPaymentRepository } from '../repositories/mock/MockPaymentRepository';
import { Payment, PaymentFilters, CreatePaymentInput } from '../types/payment';
import { User } from '../types/auth';
import { PaginatedResult } from '../types/common';
import { customerService, CustomerService } from './CustomerService';
import { invoiceService, InvoiceService } from './InvoiceService';
import { approvalService, ApprovalService } from './ApprovalService';
import { printerService } from './PrinterService';
import { openWhatsAppChat } from './whatsappShare';
import {
  validatePaymentAllocation,
  validateChequeDetails,
  canUserCollectPayment,
  autoAllocatePayment,
} from '../rules/paymentRules';
import { calculateInvoiceStatus, isPastDueDate } from '../rules/invoiceRules';

export class PaymentService {
  private repo: IPaymentRepository;
  private _customerSvc?: CustomerService;
  private _invoiceSvc?: InvoiceService;
  private _approvalSvc?: ApprovalService;

  private get customerSvc(): CustomerService {
    if (!this._customerSvc) {
      this._customerSvc = customerService;
    }
    return this._customerSvc;
  }

  private get invoiceSvc(): InvoiceService {
    if (!this._invoiceSvc) {
      this._invoiceSvc = invoiceService;
    }
    return this._invoiceSvc;
  }

  private get approvalSvc(): ApprovalService {
    if (!this._approvalSvc) {
      this._approvalSvc = approvalService;
    }
    return this._approvalSvc;
  }

  constructor(
    repo?: IPaymentRepository,
    customerSvc?: CustomerService,
    invoiceSvc?: InvoiceService,
    approvalSvc?: ApprovalService
  ) {
    this.repo = repo || new MockPaymentRepository();
    if (customerSvc) this._customerSvc = customerSvc;
    if (invoiceSvc) this._invoiceSvc = invoiceSvc;
    if (approvalSvc) this._approvalSvc = approvalSvc;

    // Bidirectional synchronization from central Approvals Engine
    const appSvc = approvalSvc || approvalService;
    if (appSvc && typeof appSvc.onAction === 'function') {
      appSvc.onAction(async (request, action, actorRole, comment) => {
      if (request.documentType === 'PAYMENT_RECEIPT' && request.documentId) {
        try {
          const payment = await this.repo.getById(request.documentId);
          if (!payment || payment.status !== 'PENDING_APPROVAL') return;

          const lastHistory = request.history[request.history.length - 1];
          const actorUser: User = {
            id: lastHistory?.actorId || 'usr-104',
            name: lastHistory?.actorName || `${actorRole} Signatory`,
            role: actorRole,
            email: 'finance@dnserp.com',
            phone: '+94 11 234 5678',
            isActive: true,
          };

          if (action === 'APPROVE') {
            await this.approvePayment(payment.id, actorUser, comment, false);
          } else if (action === 'REJECT') {
            await this.rejectPayment(payment.id, comment, actorUser, false);
          }
        } catch (err) {
          console.warn('PaymentService approval synchronization error:', err);
        }
      }
    });
  }
}

  async getPayments(filters?: PaymentFilters): Promise<PaginatedResult<Payment>> {
    return this.repo.getAll(filters);
  }

  async getPaymentById(id: string): Promise<Payment | null> {
    return this.repo.getById(id);
  }

  async updatePayment(id: string, updates: Partial<Payment>): Promise<Payment> {
    return this.repo.update(id, updates);
  }

  /**
   * Records payment collection from customer.
   * Section 21 & 56: Payment is placed in PENDING_APPROVAL.
   * Customer outstanding and invoice balances MUST NOT be reduced until Finance Manager approves!
   */
  async recordPayment(data: CreatePaymentInput, currentUser: User): Promise<Payment> {
    if (data.amount <= 0) {
      throw new Error('Payment collection amount must be greater than zero.');
    }

    const customer = await this.customerSvc.getCustomer(data.customerId);
    if (!customer) {
      throw new Error(`Customer not found: ${data.customerId}`);
    }

    // Territory scoping validation
    const territoryAuth = canUserCollectPayment(currentUser, customer);
    if (!territoryAuth.allowed) {
      throw new Error(`Permission Denied: ${territoryAuth.reason}`);
    }

    // Automatic allocation: If caller did not provide allocations, automatically allocate against oldest outstanding invoices first (FIFO)
    let effectiveAllocations = data.invoiceAllocations;
    if (!effectiveAllocations || effectiveAllocations.length === 0) {
      const customerInvoices = await this.invoiceSvc.getInvoicesByCustomer(customer.id);
      effectiveAllocations = autoAllocatePayment(data.amount, customerInvoices);
    }

    // Fetch existing balances of allocated invoices to validate allocations
    const invoiceBalances: Record<string, number> = {};
    if (effectiveAllocations && effectiveAllocations.length > 0) {
      for (const alloc of effectiveAllocations) {
        const inv = await this.invoiceSvc.getInvoiceById(alloc.invoiceId);
        if (!inv) {
          throw new Error(`Allocated invoice with ID ${alloc.invoiceId} does not exist.`);
        }
        if (inv.customerId !== customer.id) {
          throw new Error(
            `Invoice ${inv.invoiceNumber} belongs to another customer and cannot be allocated to ${customer.name}.`
          );
        }
        if (inv.status === 'CANCELLED' || inv.status === 'DRAFT') {
          throw new Error(
            `Cannot allocate payment to invoice ${inv.invoiceNumber} in status '${inv.status}'.`
          );
        }
        if (inv.balanceAmount <= 0 || inv.status === 'PAID') {
          throw new Error(`Invoice ${inv.invoiceNumber} is already fully paid.`);
        }
        const remainingUncollected = Math.max(0, inv.balanceAmount - (inv.collectedAmount || 0));
        if (inv.status === 'COLLECTED' || remainingUncollected <= 0) {
          throw new Error(
            `Invoice ${inv.invoiceNumber} is already fully collected and awaiting Head Office verification.`
          );
        }
        invoiceBalances[alloc.invoiceId] = remainingUncollected;
      }
    }

    // Validate allocations against payment amount and individual balances
    const allocValidation = validatePaymentAllocation(
      data.amount,
      effectiveAllocations || [],
      invoiceBalances
    );
    if (!allocValidation.valid) {
      throw new Error(allocValidation.error);
    }

    // Validate cheque details if Cheque method selected
    if (data.paymentMethod === 'CHEQUE') {
      const chequeValidation = validateChequeDetails({
        chequeNumber: data.chequeNumber,
        chequeDate: data.chequeDate,
        bankName: data.bankName,
      });
      if (!chequeValidation.valid) {
        throw new Error(chequeValidation.error);
      }
    }

    const now = new Date();
    const year = now.getFullYear();
    const seq = Math.floor(1000 + Math.random() * 9000);
    const receiptNumber = `REC-${year}-${seq}`;

    const effectiveRepId =
      currentUser.role === 'SALES_REP'
        ? currentUser.id
        : customer.assignedRepId || currentUser.id;
    const effectiveRepName =
      currentUser.role === 'SALES_REP'
        ? currentUser.name
        : customer.assignedRepName || currentUser.name;

    // Create Payment in PENDING_APPROVAL status (balances remain UNTOUCHED)
    const payment = await this.repo.create({
      receiptNumber,
      customerId: customer.id,
      customerName: customer.name,
      customerCode: customer.code,
      salesRepId: effectiveRepId,
      salesRepName: effectiveRepName,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
      status: 'PENDING_APPROVAL',
      handoverStatus: (data.paymentMethod === 'CASH' || data.paymentMethod === 'CHEQUE') ? 'PENDING_HANDOVER' : undefined,
      chequeNumber: data.chequeNumber,
      chequeDate: data.chequeDate,
      bankName: data.bankName,
      chequeDetails:
        data.paymentMethod === 'CHEQUE'
          ? {
              chequeNumber: data.chequeNumber || '',
              chequeDate: data.chequeDate || '',
              bankName: data.bankName || '',
              isCleared: false,
            }
          : undefined,
      invoiceAllocations: effectiveAllocations || [],
      notes: data.notes,
      collectedAt: now.toISOString(),
    });

    // Update allocated invoices to mark as Collected / Partially Collected by sales representative.
    // Balances and paidAmounts remain UNTOUCHED until Head Office approves!
    if (effectiveAllocations && effectiveAllocations.length > 0) {
      for (const alloc of effectiveAllocations) {
        const inv = await this.invoiceSvc.getInvoiceById(alloc.invoiceId);
        if (inv) {
          const allocAmount = alloc.allocatedAmount ?? (alloc as any).amount ?? 0;
          const currentCollected = inv.collectedAmount || 0;
          const newCollectedAmount = currentCollected + allocAmount;
          const newStatus = calculateInvoiceStatus(
            inv.totalAmount,
            inv.paidAmount,
            inv.dueDate,
            undefined,
            newCollectedAmount
          );
          await this.invoiceSvc.updateInvoice(inv.id, {
            collectedAmount: newCollectedAmount,
            status: newStatus,
          });
        }
      }
    }

    // Create central approval request for Finance Manager sign-off
    try {
      await this.approvalSvc.createApprovalRequest({
        documentType: 'PAYMENT_RECEIPT',
        documentId: payment.id,
        documentReferenceNumber: payment.receiptNumber,
        title: `Payment Receipt Verification: ${payment.receiptNumber}`,
        description: `Collection of LKR ${payment.amount.toLocaleString()} via ${payment.paymentMethod} from ${customer.name}. Awaiting realization confirmation.`,
        initiatorId: currentUser.id,
        initiatorName: currentUser.name,
        initiatorRole: currentUser.role,
        currentApproverRole: 'FINANCE_MANAGER',
        targetApproverRole: 'FINANCE_MANAGER',
        isSpecialScenario: false,
        status: 'PENDING',
        history: [],
      });
    } catch (e) {
      console.warn('Could not register payment approval request:', e);
    }

    return payment;
  }

  /**
   * Finance Manager approves payment.
   * Upon approval:
   * 1. Updates payment status to APPROVED
   * 2. Reduces allocated invoice balance amounts and marks PAID/PARTIALLY_PAID
   * 3. Reduces Customer Master financials (totalOutstanding, availableCredit, nearDue, overdue)
   */
  async approvePayment(
    paymentId: string,
    currentUser: User,
    comment: string = 'Payment verified and approved by Finance.',
    syncApprovalRequest: boolean = true
  ): Promise<Payment> {
    const payment = await this.repo.getById(paymentId);
    if (!payment) {
      throw new Error(`Payment record not found: ${paymentId}`);
    }

    if (payment.status !== 'PENDING_APPROVAL') {
      throw new Error(`Cannot approve payment in status '${payment.status}'.`);
    }

    const canApprove = ['FINANCE_MANAGER', 'DIRECTOR', 'MANAGER'].includes(currentUser.role);
    if (!canApprove) {
      throw new Error(
        `Role ${currentUser.role} is not authorized to approve payments. Requires Finance Manager or Director authorization.`
      );
    }

    // 1. Post GL Journal Entry atomically
    let journalEntryId: string | undefined;
    try {
      const { financeRepository } = await import('../features/finance/api');
      const accounts = await financeRepository.getAccounts();
      const arAcc = accounts.find((a) => a.code === '1020');

      let debitAcc: any;
      if (payment.paymentMethod === 'CHEQUE') {
        debitAcc = accounts.find((a) => a.code === '1018') || accounts.find((a) => a.name.toLowerCase().includes('cheque'));
      } else {
        // CASH or BANK_TRANSFER
        debitAcc =
          accounts.find((a) => a.code === '1010') ||
          accounts.find((a) => a.code === '1040') ||
          accounts.find((a) => a.name.toLowerCase().includes('bank') || a.name.toLowerCase().includes('cash'));
      }

      if (arAcc && debitAcc) {
        const journal = await financeRepository.createJournalEntry({
          date: payment.collectedAt ? payment.collectedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
          description:
            payment.paymentMethod === 'CHEQUE'
              ? `Cheque Collection: ${payment.receiptNumber} (${payment.customerName} - Chq #${payment.chequeNumber || 'N/A'})`
              : `Payment Receipt: ${payment.receiptNumber} (${payment.customerName} via ${payment.paymentMethod})`,
          reference: payment.receiptNumber,
          source: 'PAYMENT',
          lines: [
            {
              accountId: debitAcc.id,
              debit: payment.amount,
              credit: 0,
              description:
                payment.paymentMethod === 'CHEQUE'
                  ? `PDC Cheque #${payment.chequeNumber || ''} deposited to vault for ${payment.receiptNumber}`
                  : `Funds received via ${payment.paymentMethod} for ${payment.receiptNumber}`,
            },
            {
              accountId: arAcc.id,
              debit: 0,
              credit: payment.amount,
              customerId: payment.customerId,
              customerName: payment.customerName,
              description: `A/R Settlement for ${payment.customerName} (Receipt #${payment.receiptNumber})`,
            },
          ],
        });
        journalEntryId = journal.id;
      }
    } catch (glErr) {
      console.warn('Payment GL posting error:', glErr);
    }

    // 2. Update Payment status & GL reference
    const approvedPayment = await this.repo.update(payment.id, {
      status: 'APPROVED',
      approvedById: currentUser.id,
      approvedByName: currentUser.name,
      approvedAt: new Date().toISOString(),
      journalEntryId,
    });

    // 2. Apply allocations to invoices
    if (payment.invoiceAllocations && payment.invoiceAllocations.length > 0) {
      for (const alloc of payment.invoiceAllocations) {
        const inv = await this.invoiceSvc.getInvoiceById(alloc.invoiceId);
        if (inv) {
          const allocAmount = alloc.allocatedAmount ?? (alloc as any).amount ?? 0;
          if (allocAmount > inv.balanceAmount + 0.001) {
            throw new Error(
              `Cannot approve payment: Allocated amount (LKR ${allocAmount.toLocaleString()}) exceeds invoice ${inv.invoiceNumber} current balance (LKR ${inv.balanceAmount.toLocaleString()}).`
            );
          }
          const newPaidAmount = inv.paidAmount + allocAmount;
          const newBalanceAmount = Math.max(0, inv.totalAmount - newPaidAmount);
          const currentCollected = inv.collectedAmount || 0;
          const newCollectedAmount = Math.max(0, currentCollected - allocAmount);
          const newStatus = calculateInvoiceStatus(
            inv.totalAmount,
            newPaidAmount,
            inv.dueDate,
            undefined,
            newCollectedAmount
          );

          await this.invoiceSvc.updateInvoice(inv.id, {
            paidAmount: newPaidAmount,
            balanceAmount: newBalanceAmount,
            collectedAmount: newCollectedAmount,
            status: newStatus,
          });
        }
      }
    }

    // 3. Update Customer Master financials (Single Source of Truth)
    try {
      const customer = await this.customerSvc.getCustomer(payment.customerId);
      if (customer) {
        const newTotalOutstanding = Math.max(0, customer.financials.totalOutstanding - payment.amount);
        const newAvailableCredit = Math.max(0, customer.commercialTerms.creditLimit - newTotalOutstanding);

        // Recalculate customer aging based on all customer invoices
        const customerInvoices = await this.invoiceSvc.getInvoicesByCustomer(customer.id);
        let totalOverdue = 0;
        let totalNearDue = 0;
        let totalCurrent = 0;

        const now = new Date();
        const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

        for (const inv of customerInvoices) {
          if (inv.balanceAmount > 0) {
            const isOverdue = isPastDueDate(inv.dueDate, now);
            if (isOverdue) {
              totalOverdue += inv.balanceAmount;
            } else {
              const [y, m, d] = inv.dueDate.split('-').map(Number);
              const due = new Date(y, m - 1, d, 23, 59, 59, 999);
              if (due <= sevenDaysAhead) {
                totalNearDue += inv.balanceAmount;
              } else {
                totalCurrent += inv.balanceAmount;
              }
            }
          }
        }

        await this.customerSvc.updateCustomer(customer.id, {
          financials: {
            ...customer.financials,
            totalOutstanding: newTotalOutstanding,
            availableCredit: newAvailableCredit,
            overdue: totalOverdue,
            nearDue: totalNearDue,
            currentDue: totalCurrent,
            lastPaymentDate: payment.collectedAt,
            lastPaymentAmount: payment.amount,
          },
        });
      }
    } catch (err) {
      console.warn(`Customer financials update error for customer ${payment.customerId}:`, err);
    }

    // 4. Auto-register in PDC Vault if payment method is CHEQUE
    if (payment.paymentMethod === 'CHEQUE') {
      try {
        const { pdcVaultService } = await import('../features/finance/services/pdcVaultService');
        const existingPDCs = pdcVaultService.getPDCs();
        const chqNum =
          payment.chequeNumber ||
          `CHQ-${payment.receiptNumber.replace(/[^0-9]/g, '').slice(-6) || Date.now().toString().slice(-6)}`;
        const alreadyRegistered = existingPDCs.some(
          (c) =>
            c.chequeNumber.toUpperCase() === chqNum.toUpperCase() ||
            (c.receiptId && c.receiptId === payment.id) ||
            (c.receiptNumber && c.receiptNumber === payment.receiptNumber)
        );
        if (!alreadyRegistered) {
          pdcVaultService.registerCheque({
            chequeNumber: chqNum,
            receiptId: payment.id,
            receiptNumber: payment.receiptNumber,
            customerId: payment.customerId,
            customerName: payment.customerName,
            customerCode: payment.customerCode,
            drawerBank: payment.bankName || 'Commercial Bank of Ceylon',
            chequeDate: payment.chequeDate || new Date().toISOString().slice(0, 10),
            receivedDate: payment.collectedAt ? payment.collectedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
            amount: payment.amount,
            journalEntryId,
            notes: `Auto-registered via Payment approval for receipt ${payment.receiptNumber}`,
          });
        }
      } catch (pdcErr) {
        console.warn('Failed to auto-register approved cheque into PDC vault:', pdcErr);
      }
    }

    // 5. Synchronize central approval engine
    if (syncApprovalRequest) {
      try {
        const pending = await this.approvalSvc.getPendingApprovals();
        const req = pending.find(
          (r) => r.documentType === 'PAYMENT_RECEIPT' && r.documentId === payment.id
        );
        if (req) {
          await this.approvalSvc.processAction(
            req.id,
            'APPROVE',
            currentUser.id,
            currentUser.name,
            currentUser.role,
            comment
          );
        }
      } catch (err) {
        console.warn('Central approval request sync error:', err);
      }
    }

    return approvedPayment;
  }

  /**
   * Rejects payment collection.
   */
  async rejectPayment(
    paymentId: string,
    reason: string,
    currentUser: User,
    syncApprovalRequest: boolean = true
  ): Promise<Payment> {
    const payment = await this.repo.getById(paymentId);
    if (!payment) {
      throw new Error(`Payment record not found: ${paymentId}`);
    }

    if (payment.status !== 'PENDING_APPROVAL') {
      throw new Error(`Cannot reject payment in status '${payment.status}'.`);
    }

    const canReject = ['FINANCE_MANAGER', 'DIRECTOR', 'MANAGER'].includes(currentUser.role);
    if (!canReject) {
      throw new Error(`Role ${currentUser.role} is not authorized to reject payments.`);
    }

    if (!reason || reason.trim().length < 3) {
      throw new Error('A rejection reason is required.');
    }

    const rejected = await this.repo.update(payment.id, {
      status: 'REJECTED',
      rejectionReason: reason,
      rejectedById: currentUser.id,
      rejectedByName: currentUser.name,
      rejectedAt: new Date().toISOString(),
    });

    // Revert collection status on allocated invoices
    if (payment.invoiceAllocations && payment.invoiceAllocations.length > 0) {
      for (const alloc of payment.invoiceAllocations) {
        const inv = await this.invoiceSvc.getInvoiceById(alloc.invoiceId);
        if (inv) {
          const currentCollected = inv.collectedAmount || 0;
          const newCollectedAmount = Math.max(0, currentCollected - alloc.allocatedAmount);
          const newStatus = calculateInvoiceStatus(
            inv.totalAmount,
            inv.paidAmount,
            inv.dueDate,
            undefined,
            newCollectedAmount
          );

          await this.invoiceSvc.updateInvoice(inv.id, {
            collectedAmount: newCollectedAmount,
            status: newStatus,
          });
        }
      }
    }

    if (syncApprovalRequest) {
      try {
        const pending = await this.approvalSvc.getPendingApprovals();
        const req = pending.find(
          (r) => r.documentType === 'PAYMENT_RECEIPT' && r.documentId === payment.id
        );
        if (req) {
          await this.approvalSvc.processAction(
            req.id,
            'REJECT',
            currentUser.id,
            currentUser.name,
            currentUser.role,
            reason
          );
        }
      } catch (err) {
        console.warn('Central approval request sync error:', err);
      }
    }

    return rejected;
  }

  /**
   * Reverses an approved Cash or Bank Transfer payment (clerical error correction).
   * Note: Cheques cannot be reversed here; they must follow the PDC Vault dishonour/return workflow.
   */
  async reversePayment(
    paymentId: string,
    currentUser: User,
    reason: string
  ): Promise<Payment> {
    if (!reason || !reason.trim()) {
      throw new Error('A reason is required to reverse a payment.');
    }

    const payment = await this.repo.getById(paymentId);
    if (!payment) {
      throw new Error(`Payment record not found: ${paymentId}`);
    }

    if (payment.status !== 'APPROVED') {
      throw new Error(`Cannot reverse payment with status '${payment.status}'. Only APPROVED payments can be reversed.`);
    }

    if (payment.paymentMethod === 'CHEQUE') {
      throw new Error(
        'Cheque payments cannot be reversed directly through payment reversal. Please use the PDC Vault bounce/dishonour workflow.'
      );
    }

    const canReverse = ['FINANCE_MANAGER', 'DIRECTOR', 'MANAGER'].includes(currentUser.role);
    if (!canReverse) {
      throw new Error(
        `Role ${currentUser.role} is not authorized to reverse payments. Requires Finance Manager or Director authorization.`
      );
    }

    // 1. Post GL Reversal Journal Entry
    let reversalJournalId: string | undefined;
    try {
      const { financeRepository } = await import('../features/finance/api');
      const accounts = await financeRepository.getAccounts();
      const arAcc = accounts.find((a) => a.code === '1020');
      const liquidAcc =
        accounts.find((a) => a.code === '1010') ||
        accounts.find((a) => a.code === '1040') ||
        accounts.find((a) => a.name.toLowerCase().includes('bank') || a.name.toLowerCase().includes('cash'));

      if (arAcc && liquidAcc) {
        const journal = await financeRepository.createJournalEntry({
          date: new Date().toISOString().slice(0, 10),
          description: `Payment Reversal: ${payment.receiptNumber} (${reason.trim()})`,
          reference: `REV-${payment.receiptNumber}`,
          source: 'PAYMENT',
          lines: [
            {
              accountId: arAcc.id,
              debit: payment.amount,
              credit: 0,
              customerId: payment.customerId,
              customerName: payment.customerName,
              description: `Reinstate A/R for reversed receipt ${payment.receiptNumber}`,
            },
            {
              accountId: liquidAcc.id,
              debit: 0,
              credit: payment.amount,
              description: `Reversal of liquid funds for receipt ${payment.receiptNumber}`,
            },
          ],
        });
        reversalJournalId = journal.id;
      }
    } catch (glErr) {
      console.warn('Payment reversal GL posting error:', glErr);
    }

    // 2. Re-open allocated invoices
    if (payment.invoiceAllocations && payment.invoiceAllocations.length > 0) {
      for (const alloc of payment.invoiceAllocations) {
        const inv = await this.invoiceSvc.getInvoiceById(alloc.invoiceId);
        if (inv) {
          const allocAmount = alloc.allocatedAmount ?? (alloc as any).amount ?? 0;
          const newPaidAmount = Math.max(0, inv.paidAmount - allocAmount);
          const newBalanceAmount = Math.min(inv.totalAmount, inv.balanceAmount + allocAmount);
          const newStatus = calculateInvoiceStatus(
            inv.totalAmount,
            newPaidAmount,
            inv.dueDate,
            undefined,
            inv.collectedAmount || 0
          );

          await this.invoiceSvc.updateInvoice(inv.id, {
            paidAmount: newPaidAmount,
            balanceAmount: newBalanceAmount,
            status: newStatus,
          });
        }
      }
    }

    // 3. Reinstate Customer Master financials
    try {
      const customer = await this.customerSvc.getCustomer(payment.customerId);
      if (customer) {
        const newTotalOutstanding = customer.financials.totalOutstanding + payment.amount;
        const newAvailableCredit = Math.max(0, customer.commercialTerms.creditLimit - newTotalOutstanding);

        // Recalculate customer aging
        const customerInvoices = await this.invoiceSvc.getInvoicesByCustomer(customer.id);
        let totalOverdue = 0;
        let totalNearDue = 0;
        let totalCurrent = 0;

        const now = new Date();
        const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

        for (const inv of customerInvoices) {
          if (inv.balanceAmount > 0) {
            const isOverdue = isPastDueDate(inv.dueDate, now);
            if (isOverdue) {
              totalOverdue += inv.balanceAmount;
            } else {
              const [y, m, d] = inv.dueDate.split('-').map(Number);
              const due = new Date(y, m - 1, d, 23, 59, 59, 999);
              if (due <= sevenDaysAhead) {
                totalNearDue += inv.balanceAmount;
              } else {
                totalCurrent += inv.balanceAmount;
              }
            }
          }
        }

        await this.customerSvc.updateCustomer(customer.id, {
          financials: {
            ...customer.financials,
            totalOutstanding: newTotalOutstanding,
            availableCredit: newAvailableCredit,
            overdue: totalOverdue,
            nearDue: totalNearDue,
            currentDue: totalCurrent,
          },
        });
      }
    } catch (err) {
      console.warn(`Customer financials update error on reversal for customer ${payment.customerId}:`, err);
    }

    // 4. Update Payment status to REVERSED
    return await this.repo.update(payment.id, {
      status: 'REVERSED',
      reversalJournalId,
      reversedById: currentUser.id,
      reversedByName: currentUser.name,
      reversedAt: new Date().toISOString(),
      reversalReason: reason.trim(),
    });
  }

  async printReceipt(payment: Payment, remainingCustomerBalance?: number): Promise<boolean> {
    return printerService.printPaymentReceipt(payment, remainingCustomerBalance);
  }

  shareReceiptViaWhatsApp(payment: Payment, customPhone?: string): boolean {
    const allocList = payment.invoiceAllocations
      .map((a) => `• Invoice ${a.invoiceNumber}: LKR ${a.allocatedAmount.toLocaleString()}`)
      .join('\n');
    const message = [
      `*DNS IMPORT & EXPORT (PVT) LTD*`,
      `*Payment Collection Receipt: ${payment.receiptNumber}*`,
      ``,
      `*Customer:* ${payment.customerName}`,
      `*Date:* ${new Date(payment.collectedAt).toLocaleDateString()}`,
      `*Payment Method:* ${payment.paymentMethod}`,
      ...(payment.chequeNumber
        ? [`*Cheque No:* ${payment.chequeNumber}${payment.bankName ? ` (${payment.bankName})` : ''}`]
        : []),
      `*Amount Collected:* LKR ${payment.amount.toLocaleString()}`,
      `*Status:* ${payment.status === 'APPROVED' ? 'Approved & Reconciled' : 'Pending Finance Verification'}`,
      ...(allocList ? [``, `*Invoice Allocations:*`, allocList] : []),
      ``,
      `Thank you for your prompt payment!`,
    ].join('\n');
    return openWhatsAppChat(customPhone, message).opened;
  }
}

export const paymentService = new PaymentService();
