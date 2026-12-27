import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { mapBackendCustomer } from '../../services/CustomerService';
import { Customer } from '../../types/customer';
import { Quotation } from '../../types/quotation';
import { quotationService } from '../../services/QuotationService';
import { QuotationStatusBadge } from '../quotations/QuotationStatusBadge';
import { SalesOrder } from '../../types/order';
import { orderService } from '../../services/OrderService';
import { OrderStatusBadge } from '../orders/OrderStatusBadge';
import { Invoice } from '../../types/invoice';
import { invoicesApi } from '../../api/invoices/invoices.api';
import { Payment } from '../../types/payment';
import { invoicePaymentsApi, mapInvoicePaymentToUiPayment } from '../../api/invoice-payments';
import { InvoiceStatusBadge } from '../invoices/InvoiceStatusBadge';
import { PaymentStatusBadge } from '../payments/PaymentStatusBadge';
import { warrantyApi } from '../../api/warranty/warranty.api';
import type { WarrantyClaimRecord, WarrantyNoteRecord } from '../../api/warranty/warranty.types';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { PaginationControls } from '../../components/common/PaginationControls';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { AmountDisplay } from '../../components/common/AmountDisplay';
import { extractErrorMessage } from '../../api/client';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  AlertCircle,
  AlertTriangle,
  FileSpreadsheet,
  ShoppingCart,
  Receipt,
  ShieldCheck,
  Send,
  Calendar,
  CheckCircle,
  FileText,
  UserCheck,
  PlusCircle,
  Eye,
  CreditCard,
  Edit,
  CheckCircle2,
  Power,
  X,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import {
  useApproveCustomer,
  useCustomerActivities,
  useRejectCustomer,
  useUpdateCustomer,
  useUpdateCustomerStatus,
} from '../../api/customers/customers.hooks';
import type {
  CustomerActivityCategory,
  UpdateCustomerPayload,
} from '../../api/customers/customers.types';
import { CustomerCreateModal } from './CustomerCreateModal';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';

const PAYMENTS_PAGE_SIZE = 20;

function buildUpdateCustomerPayload(updates: Partial<Customer>): UpdateCustomerPayload {
  const payload: UpdateCustomerPayload = {};
  if (updates.displayName || updates.name) payload.displayName = updates.displayName || updates.name;
  if (updates.companyName !== undefined) payload.companyName = updates.companyName;
  if (updates.contactPerson !== undefined) payload.contactPerson = updates.contactPerson;
  if (updates.email !== undefined && updates.email.trim()) payload.email = updates.email.trim();
  if (updates.primaryContactNumber || updates.phone) {
    payload.primaryContactNumber = updates.primaryContactNumber || updates.phone;
  }
  if (updates.whatsappNumber !== undefined && updates.whatsappNumber.trim()) {
    payload.whatsappNumber = updates.whatsappNumber.trim();
  }
  if (updates.secondaryContactNumber || updates.secondaryPhone) {
    payload.secondaryContactNumber = updates.secondaryContactNumber || updates.secondaryPhone;
  }
  if (updates.registrationAddress || updates.address) {
    payload.registrationAddress = updates.registrationAddress || updates.address;
  }
  if (updates.areaId) payload.areaId = updates.areaId;
  if (updates.assignedRepId || updates.salesRepId) {
    payload.salesRepId = (updates.assignedRepId || updates.salesRepId) ?? undefined;
  }
  if (updates.areaManagerId) payload.areaManagerId = updates.areaManagerId;
  if (updates.loyaltyLevel) payload.loyaltyLevel = updates.loyaltyLevel;
  if (updates.customerType || updates.type) {
    payload.customerType = (updates.customerType || updates.type) as any;
  }
  if (updates.tinNumber || updates.taxNumber) {
    payload.tinNumber = updates.tinNumber || updates.taxNumber;
  }
  if (updates.vatNumber !== undefined) payload.vatNumber = updates.vatNumber ?? undefined;
  if (updates.commercialTerms?.creditDays !== undefined) {
    payload.creditPeriod = updates.commercialTerms.creditDays;
  } else if (updates.creditPeriod !== undefined && updates.creditPeriod !== null) {
    payload.creditPeriod = updates.creditPeriod;
  }
  if (updates.commercialTerms?.creditLimit !== undefined) {
    payload.creditLimit = updates.commercialTerms.creditLimit;
  } else if (updates.creditLimit !== undefined && updates.creditLimit !== null) {
    payload.creditLimit = Number(updates.creditLimit);
  }
  if (updates.commercialTerms?.paymentTermNotes !== undefined) {
    payload.paymentTermNotes = updates.commercialTerms.paymentTermNotes;
  }
  return payload;
}

function getActivityCategoryStyle(category: CustomerActivityCategory): {
  label: string;
  badgeClass: string;
} {
  switch (category) {
    case 'ACCOUNT':
      return { label: 'Account', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' };
    case 'QUOTATION':
      return { label: 'Quotation', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    case 'ORDER':
      return { label: 'Sales Order', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' };
    case 'INVOICE':
      return { label: 'Invoice', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'PAYMENT':
      return { label: 'Payment', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'WARRANTY':
      return { label: 'Warranty', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' };
  }
}

export function CustomerHubView({ customer: initialCustomer }: { customer: Customer }) {
  const navigate = useNavigate();
  const { role, hasPermission } = useAuth();
  const canApprove = role === 'SALES_MANAGER' || role === 'MANAGER' || role === 'DIRECTOR';
  const canEdit = hasPermission('customers:edit');
  const canManageStatus = role === 'DIRECTOR' || role === 'MANAGER' || role === 'SALES_MANAGER';

  const updateCustomerMutation = useUpdateCustomer();
  const approveCustomerMutation = useApproveCustomer();
  const rejectCustomerMutation = useRejectCustomer();
  const updateCustomerStatusMutation = useUpdateCustomerStatus();

  const [customer, setCustomer] = useState<Customer>(initialCustomer);
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'edit' | 'approve'>('edit');
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    setCustomer(initialCustomer);
    setStatusError(null);
  }, [initialCustomer]);

  const handleUpdateCustomer = async (id: string, updates: Partial<Customer>) => {
    if (!canEdit) {
      toast.error('Permission Denied: Sales Representatives cannot edit customer details.');
      return;
    }
    try {
      const payload = buildUpdateCustomerPayload(updates);
      const updated = await updateCustomerMutation.mutateAsync({ id, payload });
      const mapped = mapBackendCustomer(updated);
      setCustomer((prev) => ({
        ...prev,
        ...mapped,
        financials: prev.financials,
        commercialTerms: { ...prev.commercialTerms, ...mapped.commercialTerms },
      }));
      setIsEditDrawerOpen(false);
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Failed to update customer');
      toast.error(msg);
      throw err;
    }
  };

  const handleApproveCustomer = async (id: string, updates: Partial<Customer>) => {
    try {
      const payload = buildUpdateCustomerPayload(updates);
      const approved = await approveCustomerMutation.mutateAsync({
        id,
        payload: Object.keys(payload).length > 0 ? { updates: payload } : undefined,
      });
      const mapped = mapBackendCustomer(approved);
      setCustomer((prev) => ({
        ...prev,
        ...mapped,
        financials: prev.financials,
        commercialTerms: { ...prev.commercialTerms, ...mapped.commercialTerms },
      }));
      setIsEditDrawerOpen(false);
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Failed to approve customer');
      toast.error(msg);
      throw err;
    }
  };

  const handleToggleCustomerStatus = async (nextStatus: 'ACTIVE' | 'INACTIVE') => {
    setStatusError(null);
    try {
      const updated = await updateCustomerStatusMutation.mutateAsync({
        id: customer.id,
        payload: { status: nextStatus },
      });
      const mapped = mapBackendCustomer(updated);
      setCustomer((prev) => ({
        ...prev,
        ...mapped,
        financials: prev.financials,
        commercialTerms: { ...prev.commercialTerms, ...mapped.commercialTerms },
      }));
    } catch (err: unknown) {
      const msg = extractErrorMessage(
        err,
        nextStatus === 'INACTIVE'
          ? 'Customer cannot be set to INACTIVE while active invoices or active sales orders exist.'
          : 'Failed to update customer status.',
      );
      setStatusError(msg);
      toast.error(msg);
    }
  };

  const handleRejectCustomer = async (id: string, reason?: string) => {
    try {
      const rejected = await rejectCustomerMutation.mutateAsync({
        id,
        payload: reason ? { reason } : undefined,
      });
      const mapped = mapBackendCustomer(rejected);
      setCustomer((prev) => ({
        ...prev,
        ...mapped,
        financials: prev.financials,
        commercialTerms: { ...prev.commercialTerms, ...mapped.commercialTerms },
      }));
      setIsEditDrawerOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reject customer');
      console.error('Failed to reject customer:', err);
    }
  };
  const [customerQuotations, setCustomerQuotations] = useState<Quotation[]>([]);
  const [quotationsLoading, setQuotationsLoading] = useState(true);
  const [customerOrders, setCustomerOrders] = useState<SalesOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [customerInvoices, setCustomerInvoices] = useState<Invoice[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(true);
  const [customerPayments, setCustomerPayments] = useState<Payment[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsTotal, setPaymentsTotal] = useState(0);
  const activitiesQuery = useCustomerActivities(customer.id, 50);
  const customerActivities = activitiesQuery.data?.data ?? [];
  const [customerWarranties, setCustomerWarranties] = useState<WarrantyNoteRecord[]>([]);
  const [warrantiesLoading, setWarrantiesLoading] = useState(true);
  const [customerClaims, setCustomerClaims] = useState<WarrantyClaimRecord[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [pendingWarrantyCount, setPendingWarrantyCount] = useState(0);
  const [expectedWarrantyCount, setExpectedWarrantyCount] = useState(0);
  const [invoiceFilter, setInvoiceFilter] = useState<'ALL' | 'OVERDUE' | 'NEAR_DUE' | 'PENDING' | 'PAID'>('ALL');
  const isCreditOverdue = customer.financials.overdue > 0;

  useEffect(() => {
    async function loadQuotations() {
      try {
        setQuotationsLoading(true);
        const res = await quotationService.listQuotations({ customerId: customer.id });
        setCustomerQuotations(res.data);
      } catch (err) {
        console.error('Failed to load customer quotations', err);
      } finally {
        setQuotationsLoading(false);
      }
    }
    loadQuotations();
  }, [customer.id]);

  useEffect(() => {
    async function loadOrders() {
      try {
        setOrdersLoading(true);
        const res = await orderService.listOrders({ customerId: customer.id, pageSize: 50 });
        setCustomerOrders(res.data);
      } catch (err) {
        console.error('Failed to load customer orders', err);
      } finally {
        setOrdersLoading(false);
      }
    }
    loadOrders();
  }, [customer.id]);

  useEffect(() => {
    async function loadInvoices() {
      try {
        setInvoicesLoading(true);
        const res = await invoicesApi.list({ customerId: customer.id, limit: 50 });
        const mapped: Invoice[] = (res.data || []).map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          orderId: inv.orderId,
          orderNumber: inv.order?.orderNumber || '',
          customerId: inv.customerId,
          customerName: inv.customerName,
          customerCode: inv.customer?.customerCode || '',
          salesRepId: inv.salesRepId || '',
          salesRepName: inv.salesRep?.fullName || '',
          items: [],
          subtotal: Number(inv.subTotal ?? 0),
          discountTotal: Number(inv.discountTotal ?? 0),
          taxTotal: Number(inv.taxAmount ?? 0),
          totalAmount: Number(inv.totalAmount ?? 0),
          paidAmount: Number(inv.paidAmount ?? 0),
          balanceAmount: Number(inv.uncollectedAmount ?? inv.balanceAmount ?? 0),
          issueDate: inv.invoiceDate,
          dueDate: inv.dueDate,
          status: (inv.collectionStatus || inv.status) as Invoice['status'],
          createdAt: inv.createdAt,
          updatedAt: inv.updatedAt,
        }));
        setCustomerInvoices(mapped);
      } catch (err) {
        console.error('Failed to load customer invoices', err);
      } finally {
        setInvoicesLoading(false);
      }
    }
    loadInvoices();
  }, [customer.id]);

  useEffect(() => {
    setPaymentsPage(1);
  }, [customer.id]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPayments() {
      try {
        setPaymentsLoading(true);
        const res = await invoicePaymentsApi.list(
          { customerId: customer.id, page: paymentsPage, limit: PAYMENTS_PAGE_SIZE },
          controller.signal,
        );
        const raw = res.data ?? res.items ?? [];
        setCustomerPayments(raw.map(mapInvoicePaymentToUiPayment));
        setPaymentsTotal(res.meta?.total ?? raw.length);
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error('Failed to load customer payments', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setPaymentsLoading(false);
        }
      }
    }
    void loadPayments();
    return () => controller.abort();
  }, [customer.id, paymentsPage]);

  useEffect(() => {
    async function loadWarrantiesAndClaims() {
      try {
        setWarrantiesLoading(true);
        setClaimsLoading(true);
        const [notesRes, claimsRes, overviewRes] = await Promise.all([
          warrantyApi.listNotes({ customerId: customer.id, limit: 50 }),
          warrantyApi.listClaims({ customerId: customer.id, limit: 50 }).catch(() => ({ data: [] })),
          warrantyApi.getOverview({ customerId: customer.id, onlyPending: false, limit: 50 }).catch(() => null),
        ]);
        setCustomerWarranties(notesRes.data ?? []);
        setCustomerClaims(claimsRes.data ?? []);
        if (overviewRes?.summary) {
          setExpectedWarrantyCount(overviewRes.summary.totalUnitsSold);
          setPendingWarrantyCount(overviewRes.summary.totalPending);
        }
      } catch (err) {
        console.error('Failed to load customer warranty details', err);
      } finally {
        setWarrantiesLoading(false);
        setClaimsLoading(false);
      }
    }
    loadWarrantiesAndClaims();
  }, [customer.id]);

  const canShareStatement = customer.status !== 'DRAFT' && customer.status !== 'REJECT';

  const filteredInvoices = customerInvoices.filter((inv) => {
    if (invoiceFilter === 'ALL') return true;
    if (invoiceFilter === 'OVERDUE') return inv.status === 'OVERDUE';
    if (invoiceFilter === 'PAID') return inv.status === 'PAID';
    if (invoiceFilter === 'PENDING')
      return (
        inv.status === 'ISSUED' ||
        inv.status === 'PARTIALLY_PAID' ||
        inv.status === 'COLLECTED' ||
        inv.status === 'PARTIALLY_COLLECTED'
      );
    if (invoiceFilter === 'NEAR_DUE') {
      const now = new Date();
      const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const due = new Date(inv.dueDate);
      return inv.balanceAmount > 0 && due >= now && due <= sevenDays;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Pending Commercial Terms Approval Banner */}
      {customer.approvalStage !== 'APPROVED' && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 shadow-2xs">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-950">
                Customer Account Pending Approval ({customer.approvalStage})
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                Review and authorize commercial credit days, limits, assigned sales rep, and discounts before processing live orders.
              </p>
            </div>
          </div>
          {canApprove && (
            <Button
              size="sm"
              onClick={() => {
                setDrawerMode('approve');
                setIsEditDrawerOpen(true);
              }}
              className="gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 shadow-xs cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Review &amp; Approve Customer</span>
            </Button>
          )}
        </div>
      )}

      {/* Customer Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">
              {customer.code}
            </span>
            <Badge variant="outline" className="whitespace-nowrap shrink-0">
              {customer.type}
            </Badge>
            {customer.loyaltyTier && (
              <Badge variant="warning" className="whitespace-nowrap shrink-0">
                {customer.loyaltyTier} Tier
              </Badge>
            )}
            <Badge
              variant={customer.approvalStage === 'APPROVED' ? 'success' : 'warning'}
              className="whitespace-nowrap shrink-0"
            >
              {customer.approvalStage}
            </Badge>
            <Badge
              variant={
                customer.status === 'ACTIVE'
                  ? 'success'
                  : customer.status === 'SUSPENDED' || customer.status === 'REJECT'
                    ? 'destructive'
                    : 'outline'
              }
              className={`whitespace-nowrap shrink-0 ${
                customer.status === 'INACTIVE' ? 'bg-slate-100 text-slate-600 border-slate-300' : ''
              }`}
            >
              {customer.status}
            </Badge>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 mt-1">{customer.name}</h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-2">
            <span className="flex items-center gap-1">
              <Phone className="h-3.5 w-3.5 text-slate-400" /> {customer.phone}
            </span>
            {customer.email && (
              <span className="flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-slate-400" /> {customer.email}
              </span>
            )}
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" /> {customer.address}
            </span>
            <span className="flex items-center gap-1 text-slate-600 font-medium">
              <UserCheck className="h-3.5 w-3.5 text-primary" /> Rep: {customer.assignedRepName}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canApprove && customer.approvalStage !== 'APPROVED' && (
            <Button
              size="sm"
              onClick={() => {
                setDrawerMode('approve');
                setIsEditDrawerOpen(true);
              }}
              className="gap-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
              title="Review Commercial Terms & Approve Customer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Review &amp; Approve</span>
            </Button>
          )}

          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setDrawerMode('edit');
                setIsEditDrawerOpen(true);
              }}
              className="gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-50 cursor-pointer"
              title="Edit Customer Details, Commercial Terms & Assigned Sales Rep"
            >
              <Edit className="h-3.5 w-3.5 text-slate-600" />
              <span>Edit Customer</span>
            </Button>
          )}

          {canManageStatus && customer.approvalStage === 'APPROVED' && (
            <ConfirmButton
              size="sm"
              variant="outline"
              dialogVariant={customer.status === 'ACTIVE' ? 'warning' : 'success'}
              confirmTitle={customer.status === 'ACTIVE' ? 'Deactivate Customer Account?' : 'Activate Customer Account?'}
              confirmMessage={
                customer.status === 'ACTIVE'
                  ? `Set "${customer.name}" to INACTIVE? Customers with active invoices or active sales orders cannot be deactivated.`
                  : `Reactivate "${customer.name}" so sales orders and invoices can be processed again?`
              }
              confirmLabel={customer.status === 'ACTIVE' ? 'Set Inactive' : 'Activate Customer'}
              confirmVariant={customer.status === 'ACTIVE' ? 'destructive' : 'success'}
              onConfirm={() =>
                handleToggleCustomerStatus(customer.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')
              }
              className={`gap-1.5 text-xs font-medium cursor-pointer ${
                customer.status === 'ACTIVE'
                  ? 'text-amber-800 border-amber-300 hover:bg-amber-50'
                  : 'text-emerald-700 border-emerald-300 hover:bg-emerald-50'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              <span>{customer.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</span>
            </ConfirmButton>
          )}

          {role !== 'DIRECTOR' && (
            <Button
              size="sm"
              variant="default"
              disabled={customer.financials.totalOutstanding <= 0}
              onClick={() => {
                navigate(`/payments/collect/${customer.id}`);
              }}
              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
              title={
                customer.financials.totalOutstanding <= 0
                  ? 'No outstanding balance to settle'
                  : `Collect against outstanding balance of ${formatCurrency(customer.financials.totalOutstanding)}`
              }
            >
              <CreditCard className="h-3.5 w-3.5" />
              Collect Balance ({formatCurrency(customer.financials.totalOutstanding)})
            </Button>
          )}

          {canShareStatement && (
            <SendWhatsAppButton
              documentType="CUSTOMER_STATEMENT"
              documentId={customer.id}
              fallbackPhone={customer.whatsappNumber || customer.phone}
              fallbackRecipientName={customer.contactPerson || customer.name}
              label="WhatsApp Statement"
              size="sm"
            />
          )}

          {(role === 'MANAGER' || role === 'SALES_MANAGER') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/warranty')}
              className="gap-1.5 text-xs text-indigo-700 border-indigo-300 hover:bg-indigo-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" /> Warranty Desk
            </Button>
          )}
        </div>
      </div>

      {statusError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 shadow-2xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-950">Cannot Change Customer Status</p>
              <p className="mt-0.5 leading-relaxed">{statusError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="text-rose-500 hover:text-rose-800 p-1 rounded-md cursor-pointer"
            aria-label="Dismiss status error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Credit & Outstanding Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Card 1: Total Outstanding */}
        <div className="col-span-2 sm:col-span-1 p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-white shadow-xs min-w-0 overflow-hidden">
          <span className="text-xs font-medium text-slate-500 block truncate">
            Total Outstanding
          </span>
          <div className="mt-1 min-w-0">
            <AmountDisplay amount={customer.financials.totalOutstanding} className="text-slate-900 font-bold" />
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between flex-wrap gap-1">
            <span className="truncate">Limit: {formatCurrency(customer.commercialTerms.creditLimit)}</span>
            <span className="text-emerald-700 font-semibold truncate">
              Avail: {formatCurrency(Math.max(0, customer.commercialTerms.creditLimit - customer.financials.totalOutstanding))}
            </span>
          </div>
        </div>

        {/* Card 2: Current Due */}
        <div className="col-span-2 sm:col-span-1 p-3.5 sm:p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 shadow-xs min-w-0 overflow-hidden">
          <span className="text-xs font-medium text-emerald-800 block truncate">
            Current Due
          </span>
          <div className="mt-1 min-w-0">
            <AmountDisplay amount={customer.financials.currentDue} className="text-emerald-900 font-bold" />
          </div>
          <span className="text-xs text-emerald-700 block mt-1 truncate">{customer.commercialTerms.creditDays} Days Credit Policy</span>
        </div>

        {/* Card 3: Near Due (7 Days) */}
        <div className="col-span-1 p-3.5 sm:p-4 rounded-xl border border-amber-200 bg-amber-50/50 shadow-xs min-w-0 overflow-hidden">
          <span className="text-xs font-medium text-amber-800 block truncate">
            Near Due (7 Days)
          </span>
          <div className="mt-1 min-w-0">
            <AmountDisplay amount={customer.financials.nearDue} className="text-amber-900 font-bold" />
          </div>
          <span className="text-xs text-amber-700 block mt-1 truncate">Follow-up due</span>
        </div>

        {/* Card 4: Overdue */}
        <div className="col-span-1 p-3.5 sm:p-4 rounded-xl border border-rose-200 bg-rose-50/50 shadow-xs min-w-0 overflow-hidden">
          <span className="text-xs font-medium text-rose-800 block truncate">
            Overdue
          </span>
          <div className="mt-1 min-w-0">
            <AmountDisplay amount={customer.financials.overdue} className="text-rose-900 font-bold" />
          </div>
          <span className="text-xs text-rose-700 block mt-1 truncate">Immediate collection</span>
        </div>
      </div>

      {/* 360-Degree Master Hub Tabs */}
      <Tabs defaultValue="overview">
        <TabsList className="bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 w-full max-w-full overflow-x-auto justify-start no-scrollbar flex">
          <TabsTrigger value="overview">Overview & Terms</TabsTrigger>
          <TabsTrigger value="invoices">Invoices ({customerInvoices.length})</TabsTrigger>
          <TabsTrigger value="orders">Orders ({customerOrders.length})</TabsTrigger>
          <TabsTrigger value="quotations">Quotations ({customerQuotations.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments ({paymentsTotal})</TabsTrigger>
          <TabsTrigger value="warranty">Warranty ({customerWarranties.length})</TabsTrigger>
          <TabsTrigger value="activity">Field Activity ({customerActivities.length})</TabsTrigger>
        </TabsList>

        {/* 1. Overview Tab */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">Commercial Credit Terms</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Credit Limit:</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{formatCurrency(customer.commercialTerms.creditLimit)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Allowed Credit Days:</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{customer.commercialTerms.creditDays} Days</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Available Credit Balance:</span>
                  <span className="font-semibold text-emerald-700 tabular-nums">{formatCurrency(customer.financials.availableCredit)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Default Discount Privileges:</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{customer.commercialTerms.defaultDiscountPercentage}%</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Maximum Discount Allowed:</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{customer.commercialTerms.maxDiscountPercentage}%</span>
                </div>
                {customer.commercialTerms.paymentTermNotes && (
                  <div className="pt-2">
                    <span className="text-slate-500 block mb-1">Commercial Notes:</span>
                    <p className="text-slate-700 bg-slate-50 p-2.5 rounded border border-slate-100">
                      {customer.commercialTerms.paymentTermNotes}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">Account & Territory Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Operational Area:</span>
                  <span className="font-semibold text-slate-900">{customer.areaName}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Assigned Sales Representative:</span>
                  <span className="font-semibold text-slate-900">{customer.assignedRepName}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Contact Person:</span>
                  <span className="font-semibold text-slate-900">{customer.contactPerson}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Registered Shop Phone:</span>
                  <span className="font-semibold text-slate-900">{customer.phone}</span>
                </div>
                {customer.businessRegistrationNumber && (
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Business Reg Number:</span>
                    <span className="font-mono text-slate-900">{customer.businessRegistrationNumber}</span>
                  </div>
                )}
                {customer.taxNumber && (
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Tax / VAT Number:</span>
                    <span className="font-mono text-slate-900">{customer.taxNumber}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 2. Invoices Tab */}
        <TabsContent value="invoices">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold">Account Invoices & Outstanding Ledger</CardTitle>
              <div className="flex items-center gap-1.5 text-xs">
                {(['ALL', 'OVERDUE', 'NEAR_DUE', 'PENDING', 'PAID'] as const).map((filter) => (
                  <Button
                    key={filter}
                    size="sm"
                    variant={invoiceFilter === filter ? 'default' : 'outline'}
                    onClick={() => setInvoiceFilter(filter)}
                    className="text-xs h-7 px-2.5 font-medium"
                  >
                    {filter.replace('_', ' ')}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {invoicesLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">Loading customer invoices...</div>
              ) : filteredInvoices.length === 0 ? (
                <div className="py-8 text-center border rounded-lg border-dashed border-slate-200">
                  <Receipt className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs text-slate-600 font-medium">No invoices found for this filter criteria.</p>
                </div>
              ) : (
                <>
                  {/* Mobile Invoice Cards */}
                  <div className="block md:hidden space-y-3">
                    {filteredInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        onClick={() => navigate(`/invoices/${inv.id}`)}
                        className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2.5 cursor-pointer active:scale-[0.99] transition-all"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-primary whitespace-nowrap shrink-0">
                            {inv.invoiceNumber}
                          </span>
                          <div className="shrink-0">
                            <InvoiceStatusBadge status={inv.status} />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Due Date</span>
                            <span className={`font-medium ${inv.status === 'OVERDUE' ? 'text-rose-600 font-bold' : 'text-slate-700'}`}>
                              {formatDate(inv.dueDate)}
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-1">Total</span>
                            <span className="font-mono text-slate-700 tabular-nums">
                              {formatCurrency(inv.totalAmount)}
                            </span>
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 block">Balance Due</span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums text-sm">
                              {formatCurrency(inv.balanceAmount)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-400">
                            Issued: {formatDate(inv.issueDate)}
                          </span>
                          {inv.balanceAmount > 0 && role !== 'DIRECTOR' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/payments/collect/${customer.id}?invoiceId=${inv.id}`);
                              }}
                              className="text-xs h-8 px-3 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-300 font-semibold rounded-xl"
                            >
                              Pay Invoice
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Full Table */}
                  <div className="hidden md:block rounded-lg border border-slate-200 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Invoice #</TableHead>
                          <TableHead>Issue Date</TableHead>
                          <TableHead>Due Date</TableHead>
                          <TableHead className="text-right">Total (LKR)</TableHead>
                          <TableHead className="text-right">Balance Due (LKR)</TableHead>
                          <TableHead className="text-center">Status</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredInvoices.map((inv) => (
                          <TableRow
                            key={inv.id}
                            className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                            onClick={() => navigate(`/invoices/${inv.id}`)}
                          >
                            <TableCell className="font-mono text-[13px] font-medium text-primary tabular-nums">
                              <span className="hover:underline">
                                {inv.invoiceNumber}
                              </span>
                            </TableCell>
                            <TableCell className="text-[13px] text-slate-600">{formatDate(inv.issueDate)}</TableCell>
                            <TableCell className="text-[13px] text-slate-600">
                              <span className={inv.status === 'OVERDUE' ? 'text-rose-600 font-semibold' : ''}>
                                {formatDate(inv.dueDate)}
                              </span>
                            </TableCell>
                            <TableCell className="text-right font-mono text-[13px] text-slate-700 tabular-nums">
                              {formatCurrency(inv.totalAmount)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(inv.balanceAmount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <InvoiceStatusBadge status={inv.status} />
                            </TableCell>
                            <TableCell className="text-right">
                              {inv.balanceAmount > 0 && role !== 'DIRECTOR' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/payments/collect/${customer.id}?invoiceId=${inv.id}`);
                                  }}
                                  className="text-xs h-7 px-2 text-emerald-600 hover:text-emerald-800 border-emerald-300 font-medium"
                                  title="Pay Invoice"
                                >
                                  Pay
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Sales Orders Tab */}
        <TabsContent value="orders">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Sales Order History</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official sales orders placed for {customer.name}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => navigate(`/orders/new?customerId=${customer.id}`)}
                className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs h-8 gap-1.5 font-medium"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                New Sales Order
              </Button>
            </CardHeader>
            <CardContent>
              {ordersLoading ? (
                <div className="py-8 text-center text-xs text-slate-400">Loading customer orders...</div>
              ) : customerOrders.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <ShoppingCart className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="text-xs text-slate-500">No sales orders found for this customer.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/orders/new?customerId=${customer.id}`)}
                    className="text-xs font-medium"
                  >
                    Create First Sales Order
                  </Button>
                </div>
              ) : (
                <>
                  {/* Mobile Order Cards */}
                  <div className="block md:hidden space-y-3">
                    {customerOrders.map((ord) => (
                      <div
                        key={ord.id}
                        onClick={() => navigate(`/orders/${ord.id}`)}
                        className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2 cursor-pointer active:scale-[0.99] transition-all"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-primary whitespace-nowrap shrink-0">
                            {ord.orderNumber}
                          </span>
                          <div className="shrink-0">
                            <OrderStatusBadge status={ord.status} isSpecialApproval={ord.isSpecialApproval} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-slate-500">{formatDate(ord.createdAt)} • {ord.items.length} Items</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatCurrency(ord.totalAmount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Full Table */}
                  <div className="hidden md:block rounded-lg border border-slate-200 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Order #</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead className="text-center">Items</TableHead>
                          <TableHead className="text-right">Order Amount</TableHead>
                          <TableHead className="text-center">Status / Approval</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {customerOrders.map((ord) => (
                          <TableRow
                            key={ord.id}
                            className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                            onClick={() => navigate(`/orders/${ord.id}`)}
                          >
                            <TableCell className="font-mono text-[13px] font-medium text-primary tabular-nums">
                              <span className="hover:underline">
                                {ord.orderNumber}
                              </span>
                            </TableCell>
                            <TableCell className="text-[13px] text-slate-600">{formatDate(ord.createdAt)}</TableCell>
                            <TableCell className="text-center text-[13px] text-slate-600">{ord.items.length} Items</TableCell>
                            <TableCell className="text-right font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(ord.totalAmount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <OrderStatusBadge status={ord.status} isSpecialApproval={ord.isSpecialApproval} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Quotations Tab */}
        <TabsContent value="quotations">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Quotation Pipeline</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official quotations issued for {customer.name}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => navigate(`/quotations/new?customerId=${customer.id}`)}
                className="bg-primary hover:bg-primary-hover text-primary-foreground text-xs h-8 gap-1.5 font-medium"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                New Quotation
              </Button>
            </CardHeader>
            <CardContent>
              {quotationsLoading ? (
                <div className="p-6 text-center text-xs text-slate-500">Loading quotations...</div>
              ) : customerQuotations.length === 0 ? (
                <div className="p-8 text-center border rounded-lg border-dashed border-slate-200">
                  <FileSpreadsheet className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs text-slate-600 font-medium">No quotations issued for this customer yet.</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/quotations/new?customerId=${customer.id}`)}
                    className="mt-3 text-xs font-medium"
                  >
                    Create First Quotation
                  </Button>
                </div>
              ) : (
                <>
                  {/* Mobile Quotation Cards */}
                  <div className="block md:hidden space-y-3">
                    {customerQuotations.map((qt) => (
                      <div
                        key={qt.id}
                        onClick={() => navigate(`/quotations/${qt.id}`)}
                        className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2 cursor-pointer active:scale-[0.99] transition-all"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-primary whitespace-nowrap shrink-0">
                            {qt.quotationNumber}
                          </span>
                          <div className="shrink-0">
                            <QuotationStatusBadge status={qt.status} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-slate-500">{formatDate(qt.createdAt)} • {qt.items.length} Items</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatCurrency(qt.totalAmount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Full Table */}
                  <div className="hidden md:block rounded-lg border border-slate-200 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Quotation #</TableHead>
                          <TableHead>Date Issued</TableHead>
                          <TableHead>Validity</TableHead>
                          <TableHead className="text-center">Items</TableHead>
                          <TableHead className="text-right">Discount</TableHead>
                          <TableHead className="text-right">Total Amount</TableHead>
                          <TableHead className="text-center">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {customerQuotations.map((qt) => (
                          <TableRow
                            key={qt.id}
                            className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                            onClick={() => navigate(`/quotations/${qt.id}`)}
                          >
                            <TableCell className="font-mono text-[13px] font-medium text-primary tabular-nums">
                              <span className="hover:underline">
                                {qt.quotationNumber}
                              </span>
                            </TableCell>
                            <TableCell className="text-[13px] text-slate-600">{formatDate(qt.createdAt)}</TableCell>
                            <TableCell className="text-[13px] text-slate-600">{qt.validUntil}</TableCell>
                            <TableCell className="text-center text-[13px] text-slate-700">{qt.items.length} items</TableCell>
                            <TableCell className="text-right font-mono text-[13px] text-emerald-600 tabular-nums">
                              {qt.discountAmount > 0 ? formatCurrency(qt.discountAmount) : '-'}
                            </TableCell>
                            <TableCell className="text-right font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(qt.totalAmount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <QuotationStatusBadge status={qt.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Payments Tab */}
        <TabsContent value="payments">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Payment Collections Ledger</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official collection receipts issued for {customer.name}
                </p>
              </div>
              {role !== 'DIRECTOR' && (
                <Button
                  size="sm"
                  onClick={() => navigate(`/payments/collect/${customer.id}`)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 gap-1.5 font-medium"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Record Payment
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {paymentsLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">Loading payment collections...</div>
              ) : customerPayments.length === 0 ? (
                <div className="py-8 text-center border rounded-lg border-dashed border-slate-200">
                  <CreditCard className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs text-slate-600 font-medium">No payments recorded for this customer yet.</p>
                  {role !== 'DIRECTOR' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/payments/collect/${customer.id}`)}
                      className="mt-3 text-xs font-medium"
                    >
                      Record First Payment
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  {/* Mobile Payment Cards */}
                  <div className="block md:hidden space-y-3">
                    {customerPayments.map((pay) => (
                      <div
                        key={pay.id}
                        onClick={() => navigate(`/payments/${pay.id}`)}
                        className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2 cursor-pointer active:scale-[0.99] transition-all"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-primary whitespace-nowrap shrink-0">
                            {pay.receiptNumber}
                          </span>
                          <div className="shrink-0">
                            <PaymentStatusBadge status={pay.status} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-slate-500">
                            {formatDate(pay.collectedAt)} • {pay.paymentMethod}
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatCurrency(pay.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Full Table */}
                  <div className="hidden md:block rounded-lg border border-slate-200 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Receipt #</TableHead>
                          <TableHead>Invoice #</TableHead>
                          <TableHead>Collected Date</TableHead>
                          <TableHead>Method</TableHead>
                          <TableHead className="text-right">Collected Amount</TableHead>
                          <TableHead className="text-center">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {customerPayments.map((pay) => (
                          <TableRow
                            key={pay.id}
                            className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                            onClick={() => navigate(`/payments/${pay.id}`)}
                          >
                            <TableCell className="font-mono text-[13px] font-medium text-slate-900 tabular-nums">
                              <span className="text-primary hover:underline font-mono">
                                {pay.receiptNumber}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-[13px] text-slate-600 tabular-nums">
                              {pay.invoiceAllocations?.[0]?.invoiceNumber || '—'}
                            </TableCell>
                            <TableCell className="text-[13px] text-slate-600">{formatDate(pay.collectedAt)}</TableCell>
                            <TableCell className="text-[13px] text-slate-600">
                              {pay.paymentMethod} {pay.chequeNumber && `(${pay.chequeNumber})`}
                            </TableCell>
                            <TableCell className="text-right font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(pay.amount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <PaymentStatusBadge status={pay.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {paymentsTotal > PAYMENTS_PAGE_SIZE && (
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <PaginationControls
                        currentPage={paymentsPage}
                        totalItems={paymentsTotal}
                        pageSize={PAYMENTS_PAGE_SIZE}
                        onPageChange={setPaymentsPage}
                        label="payments"
                      />
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. Warranty Tab */}
        <TabsContent value="warranty" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold text-slate-900">
                  Dealer Warranty Card Reconciliation
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Physical warranty note registration status for equipment sold through {customer.name}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/warranty')}
                className="text-xs h-8 gap-1.5 font-medium"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Warranty Hub
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block text-xs font-medium">
                    Warranty-Enabled Units Sold
                  </span>
                  <span className="text-xl font-semibold text-slate-900 tabular-nums">
                    {expectedWarrantyCount} Units
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block text-xs font-medium">
                    Warranty Notes Registered
                  </span>
                  <span className="text-xl font-semibold text-emerald-700 tabular-nums">
                    {customerWarranties.length} Notes
                  </span>
                </div>
                <div className="p-3 bg-amber-50/50 rounded-lg border border-amber-200">
                  <span className="text-amber-800 block text-xs font-medium">
                    Pending Registrations
                  </span>
                  <span className="text-xl font-semibold text-amber-900 tabular-nums">
                    {pendingWarrantyCount} Pending
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Customer Registered Warranties */}
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold text-slate-900">
                Registered Warranties ({customerWarranties.length})
              </CardTitle>
              {(role === 'MANAGER' || role === 'SALES_MANAGER') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate('/warranty')}
                  className="h-8 text-xs gap-1.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Register Warranty Note
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {warrantiesLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">Loading warranties...</div>
              ) : customerWarranties.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No registered warranty notes found for this customer.
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Note #</TableHead>
                        <TableHead>Product / Barcode</TableHead>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>End Customer</TableHead>
                        <TableHead>Expiry Date</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customerWarranties.map((w) => (
                        <TableRow key={w.id}>
                          <TableCell className="font-mono font-semibold text-slate-900 text-[13px]">
                            {w.warrantyNoteNumber}
                          </TableCell>
                          <TableCell className="text-[13px]">
                            <span className="font-semibold text-slate-900">
                              {w.product?.name || '-'}
                            </span>
                            <span className="block text-xs text-slate-500 font-mono">
                              {w.unit?.barcode || '-'}
                            </span>
                          </TableCell>
                          <TableCell className="font-mono text-[13px] text-primary tabular-nums">
                            {w.invoiceNumber}
                          </TableCell>
                          <TableCell className="text-[13px] text-slate-700">
                            {w.endCustomerName}
                          </TableCell>
                          <TableCell className="text-[13px] text-slate-700">
                            {formatDate(w.warrantyExpiryDate)}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={w.isExpired ? 'destructive' : 'success'}>
                              {w.isExpired ? 'Expired' : `${w.remainingDays ?? 0}d left`}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Customer Filed Claims */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold text-slate-900">
                Filed Claims History ({customerClaims.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {claimsLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">Loading claims...</div>
              ) : customerClaims.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No warranty claims filed for this customer.
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Claim Code</TableHead>
                        <TableHead>Product</TableHead>
                        <TableHead>Complaint Date</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                        <TableHead>Replacement</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customerClaims.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                            {c.referenceCode}
                          </TableCell>
                          <TableCell className="text-[13px] text-slate-800">
                            {c.product?.name || '-'}
                          </TableCell>
                          <TableCell className="text-[13px] text-slate-600">
                            {formatDate(c.complaintDate)}
                          </TableCell>
                          <TableCell className="text-[13px] text-slate-600 max-w-[200px] truncate" title={c.complaintReason}>
                            {c.complaintReason}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={c.status === 'REPLACED' ? 'success' : c.status === 'APPROVED' ? 'warning' : 'outline'}>
                              {c.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-[13px] text-slate-600 font-mono">
                            {c.replacementBarcode || 'Pending POS'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. Field Activity Tab */}
        <TabsContent value="activity">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">Customer &amp; Field Activity Log</CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chronological account, order, invoice, payment, and warranty history for {customer.name}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void activitiesQuery.refetch()}
                disabled={activitiesQuery.isFetching}
                className="h-8 gap-1.5 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${activitiesQuery.isFetching ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {activitiesQuery.isLoading ? (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    Loading customer activity history...
                  </div>
                ) : activitiesQuery.isError ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-xs text-rose-600 font-medium">
                      {extractErrorMessage(activitiesQuery.error, 'Failed to load customer activity log.')}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void activitiesQuery.refetch()}
                      className="text-xs"
                    >
                      Retry
                    </Button>
                  </div>
                ) : customerActivities.length === 0 ? (
                  <div className="py-8 text-center text-slate-500 text-xs">
                    No customer activities recorded yet.
                  </div>
                ) : (
                  customerActivities.map((act) => {
                    const style = getActivityCategoryStyle(act.category);
                    return (
                      <div
                        key={act.id}
                        className="p-3.5 bg-white rounded-xl border border-slate-200 text-xs flex items-start gap-3 hover:border-slate-300 transition-colors"
                      >
                        <div className="p-2 rounded-lg bg-primary-light text-primary mt-0.5 shrink-0">
                          <Clock className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">{act.title}</span>
                              <Badge variant="outline" className={`text-[10px] py-0 ${style.badgeClass}`}>
                                {style.label}
                              </Badge>
                            </div>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {formatDateTime(act.date)}
                            </span>
                          </div>
                          <p className="text-slate-600 leading-relaxed">{act.summary}</p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <span className="text-[11px] text-slate-500 font-medium">
                              Recorded by {act.author}
                              {act.authorRole ? ` (${act.authorRole.replace(/_/g, ' ')})` : ''}
                            </span>
                            {act.entityPath && (
                              <button
                                type="button"
                                onClick={() => navigate(act.entityPath!)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                              >
                                <span>View Record</span>
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <CustomerCreateModal
        open={isEditDrawerOpen}
        onOpenChange={(open) => {
          setIsEditDrawerOpen(open);
          if (!open) setDrawerMode('edit');
        }}
        editingCustomer={customer}
        mode={drawerMode}
        onUpdate={handleUpdateCustomer}
        onApprove={handleApproveCustomer}
        onReject={handleRejectCustomer}
        onCreate={async () => {}}
      />
    </div>
  );
}
