import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCustomers } from '../../hooks/useCustomers';
import { useDebounce } from '../../hooks/useDebounce';
import { CustomerTable } from './CustomerTable';
import { CustomerCreateModal } from './CustomerCreateModal';
import { PageHeader } from '../../components/common/PageHeader';
import { PaginationControls } from '../../components/common/PaginationControls';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { TableLoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { AlertCircle, Search, Users, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { Customer, CustomerApprovalStage } from '../../types/customer';
import { useAuth } from '../../hooks/useAuth';
import { extractErrorMessage } from '../../api/client';
import { toast } from 'sonner';

export function CustomerListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission, role, currentUser } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 350);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('edit');
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Strictly filter for customers who have completed the onboarding process (approvalStage: APPROVED)
  const initialFilters = useMemo(() => {
    return {
      page: 1,
      pageSize: 20,
      salesRepId: role === 'SALES_REP' ? currentUser.id : undefined,
      areaId: role === 'AREA_MANAGER' ? currentUser.areaId : undefined,
      approvalStage: 'APPROVED' as CustomerApprovalStage,
    };
  }, [role, currentUser.id, currentUser.areaId]);

  const {
    customers,
    loading,
    error,
    filters,
    total,
    totalPages,
    refetch,
    createCustomer,
    updateCustomer,
    updateCustomerStatus,
    deleteCustomer,
    setFilters,
  } = useCustomers(initialFilters);

  // Clamp current page if totalPages shrinks (e.g., after deleting the last record on a later page)
  useEffect(() => {
    const currentPage = filters?.page ?? 1;
    if (!loading && (totalPages ?? 1) >= 1 && currentPage > (totalPages ?? 1)) {
      setFilters((prev) => ({ ...prev, page: totalPages ?? 1 }));
    }
  }, [loading, filters?.page, totalPages, setFilters]);

  // Guarantee only approved (fully onboarded) customers are shown in Customer Master
  const approvedCustomers = useMemo(() => {
    return customers.filter((c) => c.approvalStage === 'APPROVED');
  }, [customers]);

  // Only update filters when debouncedSearch actually changes (avoids duplicate fetch on mount)
  useEffect(() => {
    const nextSearch = debouncedSearch.trim() || undefined;
    setFilters((prev) => {
      const nextSalesRepId = role === 'SALES_REP' ? currentUser.id : undefined;
      const nextAreaId = role === 'AREA_MANAGER' ? currentUser.areaId : undefined;
      if (
        prev.search === nextSearch &&
        prev.salesRepId === nextSalesRepId &&
        prev.areaId === nextAreaId
      ) {
        return prev;
      }
      return {
        ...prev,
        search: nextSearch,
        page: 1,
        salesRepId: nextSalesRepId,
        areaId: nextAreaId,
        approvalStage: 'APPROVED',
      };
    });
  }, [debouncedSearch, role, currentUser.id, currentUser.areaId, setFilters]);

  const handleSearch = (q: string) => {
    setSearchTerm(q);
  };

  const handlePageChange = (page: number) => {
    setFilters((prev) => ({ ...prev, page }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePageSizeChange = (pageSize: number) => {
    setFilters((prev) => ({ ...prev, page: 1, pageSize }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleStatus = async (customer: Customer, nextStatus: 'ACTIVE' | 'INACTIVE') => {
    setStatusError(null);
    try {
      await updateCustomerStatus(customer.id, { status: nextStatus });
    } catch (err: unknown) {
      const msg = extractErrorMessage(
        err,
        nextStatus === 'INACTIVE'
          ? 'Customer cannot be deactivated while active invoices or active sales orders exist.'
          : 'Failed to update customer status.',
      );
      setStatusError(msg);
      toast.error(msg);
    }
  };

  const canEdit = hasPermission('customers:edit');
  const canManageStatus = role === 'DIRECTOR' || role === 'MANAGER' || role === 'SALES_MANAGER';

  return (
    <div className="space-y-6">
      {/* Standardized Page Header */}
      <PageHeader
        title="Customer Master"
        subtitle={
          role === 'SALES_REP'
            ? `Displaying verified accounts assigned directly to you (${currentUser.name}).`
            : role === 'AREA_MANAGER'
            ? `Displaying verified active accounts in your managed area (${currentUser.areaName || 'Kelaniya'}).`
            : 'Single central repository of verified active dealers, credit lines, payment terms, and route assignments.'
        }
        badge={
          role === 'SALES_REP' ? (
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs font-semibold gap-1">
              <ShieldCheck className="h-3 w-3" /> Assigned Territory
            </Badge>
          ) : role === 'AREA_MANAGER' ? (
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-semibold gap-1">
              <ShieldCheck className="h-3 w-3" /> Area Scoped
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-mono">
              Active Directory
            </Badge>
          )
        }
        breadcrumbs={
          role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER'
            ? [{ label: 'Customer Master' }]
            : [
                { label: 'Sales & Orders', href: '/orders' },
                { label: 'Customer Master' },
              ]
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} shortcut={['Alt', 'R']} shortcutLabel="Refresh" className="gap-1.5 h-9">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </Button>
          </div>
        }
      />

      {/* Filter toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by code, customer name, contact person, or phone..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="pl-9 text-xs"
          />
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
              <p className="font-semibold text-rose-950">Unable to Update Customer Status</p>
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

      {/* Customer Master Table or Empty/Loading States */}
      {loading ? (
        <TableLoadingSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : approvedCustomers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No onboarded customers found"
          description="Try adjusting your search criteria or clear active filters."
        />
      ) : (
        <div className="space-y-4">
          <CustomerTable
            customers={approvedCustomers}
            onView={(c) => navigate(`/customers/${c.id}`, { state: { from: location.pathname + location.search } })}
            onEdit={
              canEdit
                ? (c) => {
                    setEditingCustomer(c);
                    setModalMode('edit');
                    setCreateModalOpen(true);
                  }
                : undefined
            }
            onToggleStatus={canManageStatus ? handleToggleStatus : undefined}
            onDelete={(c) => deleteCustomer(c.id)}
          />

          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2 shadow-2xs">
            <PaginationControls
              currentPage={filters?.page ?? 1}
              totalItems={total ?? approvedCustomers.length}
              pageSize={filters?.pageSize ?? 20}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
              pageSizeOptions={[10, 20, 50, 100]}
              label="customers"
            />
          </div>
        </div>
      )}

      {/* Customer Edit Drawer */}
      <CustomerCreateModal
        open={createModalOpen}
        onOpenChange={(open) => {
          setCreateModalOpen(open);
          if (!open) {
            setEditingCustomer(null);
            setModalMode('edit');
          }
        }}
        onCreate={async (data) => {
          await createCustomer(data);
        }}
        onUpdate={async (id, data) => {
          await updateCustomer(id, data);
        }}
        editingCustomer={editingCustomer}
        mode={modalMode}
      />
    </div>
  );
}
