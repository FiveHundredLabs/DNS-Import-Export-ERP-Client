import { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useQuotations } from '../../hooks/useQuotations';
import { useAuth } from '../../hooks/useAuth';
import { Quotation, QuotationStatus } from '../../types/quotation';
import { Customer } from '../../types/customer';
import { customerService } from '../../services/CustomerService';
import { QuotationStatusBadge } from './QuotationStatusBadge';
import { QuotationConvertModal } from './QuotationConvertModal';
import { PaginationControls } from '../../components/common/PaginationControls';
import { ShortcutKbd } from '../../components/common/ShortcutHints';
import { toast } from 'sonner';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { AmountDisplay } from '../../components/common/AmountDisplay';
import { StatCard } from '../../components/common/StatCard';
import { PageHeader } from '../../components';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { SendWhatsAppButton } from '../../components/common/SendWhatsAppButton';
import { quotationsApi } from '../../api/quotations/quotations.api';
import type { QuotationDocumentData } from '../../api/quotations/quotations.types';
import { QuotationPrintDocument, printQuotationDocument } from './QuotationPrintDocument';
import {
  FileSpreadsheet,
  Plus,
  Search,
  ArrowUpDown,
  Share2,
  Printer,
  Eye,
  CheckCircle,
  Clock,
  ShoppingCart,
  DollarSign,
  UserCheck,
  Filter,
  Building2,
  ChevronRight,
} from 'lucide-react';

const STATUS_FILTERS: Array<{ label: string; value: QuotationStatus | 'ALL' }> = [
  { label: 'All Quotations', value: 'ALL' },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Pending Approval', value: 'PENDING_APPROVAL' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Converted', value: 'CONVERTED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Expired', value: 'EXPIRED' },
];

export function QuotationListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const initialCustomerId = searchParams.get('customerId') || undefined;

  const {
    quotations,
    summary,
    loading,
    error,
    filters,
    setFilters,
    total,
    convertToSalesOrder,
  } = useQuotations(
    initialCustomerId
      ? { page: 1, pageSize: 15, status: 'ALL', sortByDate: 'desc', customerId: initialCustomerId }
      : undefined
  );

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convertingQuotation, setConvertingQuotation] = useState<Quotation | null>(null);
  const [printData, setPrintData] = useState<QuotationDocumentData | null>(null);

  const handlePrintQuotation = async (quotation: Quotation) => {
    try {
      const documentData = await quotationsApi.getDocumentData(quotation.id);
      flushSync(() => setPrintData(documentData));
      await printQuotationDocument();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Quotation document could not be loaded for printing.');
    }
  };

  const handleConvertToOrder = async (q: Quotation) => {
    try {
      setConvertingId(q.id);
      const res = await convertToSalesOrder(q.id, {
        deliveryAddress: q.customerAddressSnapshot,
        deliveryDate: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
      });
      toast.success(`Quotation ${q.quotationNumber} successfully converted to Sales Order ${res.orderNumber}!`, {
        action: {
          label: 'View Order',
          onClick: () => navigate(`/orders/${res.id || res.orderNumber}`),
        },
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to convert quotation to order.');
    } finally {
      setConvertingId(null);
    }
  };

  useEffect(() => {
    async function loadCustomers() {
      try {
        const res = await customerService.listCustomers(
          currentUser.role === 'SALES_REP'
            ? { assignedRepId: currentUser.id, status: 'ACTIVE', page: 1, pageSize: 100 }
            : currentUser.role === 'AREA_MANAGER'
            ? { areaId: currentUser.areaId, status: 'ACTIVE', page: 1, pageSize: 100 }
            : { status: 'ACTIVE', page: 1, pageSize: 100 }
        );
        setCustomers(res.data);
      } catch (err) {
        console.error('Failed to load customers for filter', err);
      }
    }
    loadCustomers();
  }, [currentUser]);

  const handleSearchChange = (value: string) => {
    setFilters({ ...filters, search: value, page: 1 });
  };

  const handleCustomerFilter = (custId: string) => {
    setFilters({ ...filters, customerId: custId ? custId : undefined, page: 1 });
  };

  const handleStatusFilter = (status: QuotationStatus | 'ALL') => {
    setFilters({ ...filters, status, page: 1 });
  };

  const handleToggleSort = () => {
    const nextSort = filters.sortByDate === 'asc' ? 'desc' : 'asc';
    setFilters({ ...filters, sortByDate: nextSort });
  };

  // Repository-wide KPI summary across all matching quotations (not only current page)
  const totalQuotesCount = summary.totalCount;
  const pendingCount = summary.pendingApprovalCount;
  const convertedCount = summary.convertedCount;
  const totalPipelineValue = summary.totalPipelineValue;

  return (
    <div className="space-y-6">
      {/* Standardized Page Header and Action */}
      <PageHeader
        title={
          <span className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-7 w-7 text-primary" />
            <span>Quotation Management</span>
          </span>
        }
        subtitle="Standard customer price proposals, discount threshold approvals, and sales order conversions."
        badge={<Badge variant="outline" className="text-xs">Sales</Badge>}
        actions={
          <Button
            onClick={() => navigate('/quotations/new')}
            aria-keyshortcuts="Alt+Shift+Q"
            className="bg-primary hover:bg-primary-hover text-primary-foreground gap-2 shadow-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>New Quotation</span>
            <ShortcutKbd keys={['Alt', 'Shift', 'Q']} className="border-white/25 bg-white/15 text-white" />
          </Button>
        }
      />

      {/* Role Scoping Banner */}
      {currentUser.role === 'SALES_REP' ? (
        <div className="rounded-lg bg-primary-light border border-primary-border p-3 text-xs flex items-center justify-between text-indigo-900">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" />
            <span>
              <strong>Territory Scoped View:</strong> Showing quotations created by you (
              <span className="font-semibold">{currentUser.name}</span>) for your assigned dealers.
            </span>
          </div>
          <span className="text-xs font-medium text-primary bg-white px-2.5 py-0.5 rounded border border-primary-border">
            Loyalty-Based Discount Rules
          </span>
        </div>
      ) : currentUser.role === 'AREA_MANAGER' ? (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs flex items-center justify-between text-emerald-900">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-emerald-700" />
            <span>
              <strong>Area Scoped View:</strong> Showing quotations for customers in your assigned area (
              <span className="font-semibold">{currentUser.areaName || currentUser.areaId || 'Assigned Area'}</span>).
            </span>
          </div>
          <span className="text-xs font-medium text-emerald-700 bg-white px-2.5 py-0.5 rounded border border-emerald-200">
            Loyalty-Based Discount Rules
          </span>
        </div>
      ) : (
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs flex items-center justify-between text-slate-700">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500" />
            <span>
              <strong>Enterprise Scope:</strong> Viewing all area quotations across the distribution network as{' '}
              <span className="font-semibold">{currentUser.role.replace('_', ' ')}</span>.
            </span>
          </div>
        </div>
      )}

      {/* Metrics Row (Standardized Summary Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Total Quotes"
          value={totalQuotesCount}
          icon={FileSpreadsheet}
          variant="indigo"
        />

        <StatCard
          title="Pending Approval"
          value={pendingCount}
          icon={Clock}
          variant="amber"
        />

        <StatCard
          title="Converted Orders"
          value={convertedCount}
          icon={ShoppingCart}
          variant="emerald"
        />

        <StatCard
          title="Pipeline Value"
          value={totalPipelineValue}
          icon={DollarSign}
          variant="blue"
        />
      </div>

      {/* Filters and Search Bar */}
      <Card className="shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by Quotation #, Dealer Name, Code, or Sales Rep..."
                value={filters.search || ''}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-9 text-xs h-9"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap gap-2 shrink-0">
              <div className="relative min-w-48">
                <Select
                  value={filters.customerId || '__all__'}
                  onValueChange={(val) => handleCustomerFilter(val === '__all__' ? '' : val)}
                >
                  <SelectTrigger aria-label="Filter by Customer" className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700">
                    <SelectValue placeholder="All Customers / Dealers" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Customers / Dealers</SelectItem>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleToggleSort}
                className="text-xs h-9 gap-1.5 shrink-0"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
                Date: {filters.sortByDate === 'asc' ? 'Oldest First' : 'Newest First'}
              </Button>
            </div>
          </div>

          {/* Status Pill Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {STATUS_FILTERS.map((f) => {
              const isActive = (filters.status || 'ALL') === f.value;
              return (
                <button
                  key={f.value}
                  onClick={() => handleStatusFilter(f.value)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Quotations Table */}
      <Card className="shadow-xs overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <TableLoadingSkeleton cols={6} rows={5} />
          ) : error ? (
            <div className="p-8 text-center text-xs text-rose-600">{error}</div>
          ) : quotations.length === 0 ? (
            <div className="p-12 text-center">
              <FileSpreadsheet className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-700 text-sm">No quotations found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No quotations match your current search or status filter. Create a new quotation to begin.
              </p>
              <Button
                onClick={() => navigate('/quotations/new')}
                size="sm"
                className="mt-4 bg-primary hover:bg-primary-hover text-primary-foreground gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Create First Quotation
              </Button>
            </div>
          ) : (
            <>
              {/* 1. Mobile Cards View (Visible on small screens, hidden on md+) */}
              <div className="block md:hidden p-3 space-y-3">
                {quotations.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => navigate(`/quotations/${q.id}`, { state: { from: location.pathname + location.search } })}
                    className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs hover:border-primary/50 transition-all cursor-pointer active:scale-[0.99]"
                  >
                    {/* Top Row: Quotation # & Status Badge */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 shrink-0 min-w-0">
                        <span className="font-mono text-xs font-bold text-primary tabular-nums whitespace-nowrap shrink-0">
                          {q.quotationNumber}
                        </span>
                        <span className="text-[10.5px] text-slate-400 font-mono whitespace-nowrap shrink-0">
                          • {q.items.length} {q.items.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <div className="shrink-0">
                        <QuotationStatusBadge status={q.status} />
                      </div>
                    </div>

                    {/* Customer Info */}
                    <div className="mt-2">
                      <h4 className="text-xs font-bold text-slate-900 leading-snug truncate">
                        {q.customerNameSnapshot}
                      </h4>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono mt-0.5">
                        <span className="whitespace-nowrap shrink-0">{q.customerCodeSnapshot}</span>
                        <span>•</span>
                        <span>Valid until {q.validUntil}</span>
                      </div>
                    </div>

                    {/* Middle: Amount & Discount */}
                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">Total Amount</span>
                        <div className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(q.totalAmount)}
                        </div>
                        {q.discountAmount > 0 && (
                          <span className="text-[10.5px] text-emerald-600 font-medium">
                            Saved {formatCurrency(q.discountAmount)}
                          </span>
                        )}
                      </div>
                      <div className="text-right text-[11px] text-slate-400">
                        <span>Issued: {formatDate(q.createdAt)}</span>
                      </div>
                    </div>

                    {/* Bottom Actions: WhatsApp, Print, Convert */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {(q.status === 'APPROVED' || q.status === 'CONVERTED') && (
                          <SendWhatsAppButton
                            documentType="QUOTATION"
                            documentId={q.id}
                            fallbackPhone={q.customerPhoneSnapshot}
                            fallbackRecipientName={q.customerNameSnapshot}
                            label="WhatsApp"
                            size="sm"
                            stopPropagation
                            className="h-8 px-2.5 text-xs rounded-xl"
                            title="Send Quotation via WhatsApp"
                          />
                        )}

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handlePrintQuotation(q);
                          }}
                          className="h-8 px-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                          title="Print Quotation"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {q.status === 'APPROVED' ? (
                        <Button
                          variant="default"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConvertingQuotation(q);
                          }}
                          className="h-8 px-3 text-xs bg-primary hover:bg-primary-hover text-primary-foreground font-semibold rounded-xl cursor-pointer gap-1"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          <span>Convert to SO</span>
                        </Button>
                      ) : (
                        <span className="inline-flex items-center text-xs font-semibold text-primary gap-0.5">
                          Details <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* 2. Desktop Full Table View (Hidden on mobile, block on md+) */}
              <div className="hidden md:block overflow-x-auto [scrollbar-width:thin]">
                <Table className="min-w-[920px]">
                  <TableHeader>
                    <TableRow className="bg-slate-50/80">
                      <TableHead className="w-32">Quotation #</TableHead>
                      <TableHead>Customer / Dealer</TableHead>
                      <TableHead className="w-28">Date Issued</TableHead>
                      <TableHead className="w-24 text-center">Items</TableHead>
                      <TableHead className="w-32 text-right">Grand Total</TableHead>
                      <TableHead className="w-32 text-center">Status</TableHead>
                      <TableHead className="w-44 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {quotations.map((q) => (
                      <TableRow
                        key={q.id}
                        className="hover:bg-slate-50/70 cursor-pointer transition-colors focus:outline-hidden focus:bg-slate-50"
                        tabIndex={0}
                        onClick={() => navigate(`/quotations/${q.id}`, { state: { from: location.pathname + location.search } })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            navigate(`/quotations/${q.id}`, { state: { from: location.pathname + location.search } });
                          }
                        }}
                      >
                        <TableCell className="font-mono text-xs font-bold text-primary">
                          <span className="hover:underline text-left">
                            {q.quotationNumber}
                          </span>
                          <div className="text-[10px] font-normal text-slate-400">
                            Rep: {q.salesRepNameSnapshot}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="font-semibold text-slate-900 text-xs truncate max-w-xs">
                            {q.customerNameSnapshot}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Code: {q.customerCodeSnapshot} | Exp: {q.validUntil}
                          </div>
                        </TableCell>

                        <TableCell className="text-[13px] text-slate-600">
                          {formatDate(q.createdAt)}
                        </TableCell>

                        <TableCell className="text-center text-[13px] text-slate-700 font-normal">
                          {q.items.length} {q.items.length === 1 ? 'item' : 'items'}
                        </TableCell>

                        <TableCell className="text-right tabular-nums text-[13.5px] font-semibold text-slate-900">
                          {formatCurrency(q.totalAmount)}
                          {q.discountAmount > 0 && (
                            <div className="text-xs text-emerald-600 font-normal mt-0.5">
                              - {formatCurrency(q.discountAmount)} disc
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <QuotationStatusBadge status={q.status} />
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {(q.status === 'APPROVED' || q.status === 'CONVERTED') && (
                              <SendWhatsAppButton
                                documentType="QUOTATION"
                                documentId={q.id}
                                fallbackPhone={q.customerPhoneSnapshot}
                                fallbackRecipientName={q.customerNameSnapshot}
                                iconOnly
                                stopPropagation
                                size="icon-sm"
                                title="Send Quotation via WhatsApp"
                              />
                            )}

                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePrintQuotation(q);
                              }}
                              className="text-slate-600 hover:bg-slate-100"
                              title="Print Quotation"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>

                            {q.status === 'APPROVED' && (
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={convertingId === q.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleConvertToOrder(q);
                                }}
                                className="text-primary border-primary-border hover:bg-primary-light font-medium"
                                title="Convert to Sales Order"
                              >
                                <ShoppingCart className="h-3 w-3 mr-1" />
                                {convertingId === q.id ? '...' : 'Order'}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination Controls */}
              <div className="border-t border-slate-100 px-4 py-2 bg-slate-50/40">
                <PaginationControls
                  currentPage={filters.page || 1}
                  totalItems={total}
                  pageSize={filters.pageSize || 15}
                  onPageChange={(page) => setFilters({ ...filters, page })}
                  onPageSizeChange={(pageSize) => setFilters({ ...filters, page: 1, pageSize })}
                  pageSizeOptions={[10, 15, 25, 50]}
                  label="quotations"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Mobile Conversion Modal */}
      {convertingQuotation && (
        <QuotationConvertModal
          isOpen={!!convertingQuotation}
          onClose={() => setConvertingQuotation(null)}
          quotation={convertingQuotation}
          onConfirmConvert={async (details) => {
            const order = await convertToSalesOrder(convertingQuotation.id, details);
            toast.success(
              `Quotation ${convertingQuotation.quotationNumber} successfully converted to Sales Order ${order.orderNumber}!`,
              {
                action: {
                  label: 'View Order',
                  onClick: () => navigate(`/orders/${order.id || order.orderNumber}`),
                },
              }
            );
            return {
              orderNumber: order.orderNumber,
              quotationId: convertingQuotation.id,
              quotationNumber: convertingQuotation.quotationNumber,
              customerId: convertingQuotation.customerId,
              customerNameSnapshot: convertingQuotation.customerNameSnapshot,
              salesRepId: convertingQuotation.salesRepId,
              salesRepNameSnapshot: convertingQuotation.salesRepNameSnapshot,
              items: convertingQuotation.items.map((item, index) => ({
                ...item,
                unitPriceSnapshot: order.items?.[index]?.unitPriceSnapshot ?? item.unitPriceSnapshot,
                stockBatchId: order.items?.[index]?.stockBatchId ?? item.stockBatchId,
                batchNumberSnapshot: order.items?.[index]?.batchNumberSnapshot ?? item.batchNumberSnapshot,
              })),
              subtotal: convertingQuotation.subtotal,
              discountAmount: convertingQuotation.discountAmount,
              taxAmount: convertingQuotation.taxAmount,
              totalAmount: order.totalAmount,
              commercialRevision: order.commercialRevision,
              requiresPriceConfirmation: order.requiresPriceConfirmation,
              taxEnabled: convertingQuotation.taxEnabled,
              taxRatePercentage: convertingQuotation.taxRatePercentage,
              deliveryAddress: details.deliveryAddress,
              deliveryDate: details.deliveryDate,
              customerPoNumber: details.customerPoNumber,
              convertedAt: new Date().toISOString(),
            };
          }}
        />
      )}
      {printData && <QuotationPrintDocument data={printData} />}
    </div>
  );
}
