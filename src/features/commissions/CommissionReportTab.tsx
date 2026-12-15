import { Select } from '../../components/ui/select';
import { FinanceEmptyState } from '../finance/components/FinanceEmptyState';
import { useDebounce } from '../../hooks/useDebounce';
import { commissionReviewState } from './commissionReviewState';
import { commissionsApi } from '../../api/commissions/commissions.api';
import { DocumentExportActions } from '../../components/common/DocumentExportActions';
import { documentTable } from '../../services/documentExport';
import { collectPages } from '../../utils/collectPages';
import { extractErrorMessage } from '../../api/client';
import React, { useState } from 'react';
import {
  COMMISSION_ROLES,
  COMMISSION_ROLE_LABELS,
  CommissionPeriodRecord,
  CommissionReportRow,
  CommissionRoleCode,
} from '../../api/commissions/commissions.types';
import {
  useApproveCommissionPeriod,
  useCommissionReport,
  useSubmitCommissionPeriod,
} from '../../api/commissions/commissions.hooks';
import { formatCurrency } from '../../utils/formatters';
import { Card, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { ConfirmButton } from '../../components/ui/confirm-button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Info,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';

interface CommissionReportTabProps {
  periods: CommissionPeriodRecord[];
  selectedPeriodId: string;
  onSelectPeriod: (periodId: string) => void;
  canApprove?: boolean;
  financeReview?: boolean;
}

export function CommissionReportTab({
  periods,
  selectedPeriodId,
  onSelectPeriod,
  canApprove = false,
  financeReview = false,
}: CommissionReportTabProps) {
  const [roleFilter, setRoleFilter] = useState<'ALL' | CommissionRoleCode>('ALL');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 250);
  const currentSearch = financeReview ? debouncedSearch : search.trim();
  const searching = financeReview && debouncedSearch !== search.trim();
  const Picker = financeReview ? Select : 'select';
  const [page, setPage] = useState(1);
  const [breakdownItem, setBreakdownItem] = useState<CommissionReportRow | null>(null);

  const { data: report, isLoading, error, refetch } = useCommissionReport(
    {
      periodId: selectedPeriodId || undefined,
      roleCode: roleFilter === 'ALL' ? undefined : roleFilter,
      search: currentSearch || undefined,
      page,
      limit: 25,
    },
    Boolean(selectedPeriodId),
  );

  const submitPeriod = useSubmitCommissionPeriod();
  const approvePeriod = useApproveCommissionPeriod();

  const activePeriod = report?.period ?? periods.find((p) => p.id === selectedPeriodId) ?? null;

  const reviewState = activePeriod && commissionReviewState(activePeriod);
  const canSubmit = reviewState === 'ready-to-submit';
  const actionError = submitPeriod.error ?? approvePeriod.error;
  const filtersActive = Boolean(search || roleFilter !== 'ALL');
  const stateLabel = {
    'in-progress': 'In progress',
    'ready-to-submit': 'Ready to submit',
    'ready-to-approve': 'Awaiting approval',
    approved: 'Approved',
  };
  const isSaving = submitPeriod.isPending || approvePeriod.isPending;

  const reportItems = report?.items ?? [];
  const reportSummary = report?.summary;
  const reportMeta = report?.meta;

  const loadExport = async () => {
    const fetchReport = (page: number) => commissionsApi.getPeriodReport({
      periodId: selectedPeriodId,
      roleCode: roleFilter === 'ALL' ? undefined : roleFilter,
      search: search.trim() || undefined,
      page,
      limit: 100,
    });
    const toPage = (data: Awaited<ReturnType<typeof fetchReport>>) => ({
      data: data.items,
      meta: { page: data.meta.page, total: data.meta.total, pageSize: data.meta.limit },
    });
    const first = await fetchReport(1);
    const items = await collectPages(toPage(first), async (page) => toPage(await fetchReport(page)), (item) => item.userId);
    const start = first.period.startDate.slice(0, 10);
    const end = first.period.endDate.slice(0, 10);
    return {
      title: 'Commission Report',
      filename: `Commission_Report_${start}_to_${end}`,
      details: [
        ['Period', `${start} to ${end}`],
        ['Status', `${first.period.status.replace(/_/g, ' ')} / ${first.isSnapshot ? 'Frozen snapshot' : 'Live calculation'}`],
        ['Role', roleFilter === 'ALL' ? null : COMMISSION_ROLE_LABELS[roleFilter]],
        ['Search', search.trim()],
      ] as const,
      tables: [documentTable('Employee Commissions', items, [
        { label: 'Employee', value: (row) => row.userName, width: 1.55,
          pdf: { width: 2.15, value: (row) => [
            row.userName, COMMISSION_ROLE_LABELS[row.roleCode] || row.roleCode, row.areaName,
          ].filter(Boolean).join('\n') } },
        { label: 'Role', value: (row) => COMMISSION_ROLE_LABELS[row.roleCode] || row.roleCode, width: 1.25, pdf: false },
        { label: 'Scope', value: (row) => row.areaName || row.scopeType, pdf: false },
        { label: 'Scenario', value: (row) => row.scenarioUsed.replace(/_/g, ' '), pdf: false },
        { label: 'Effective start', value: (row) => row.effectiveStartDate.slice(0, 10), pdf: false },
        { label: 'Sales (LKR)', value: (row) => row.qualifyingSales, format: 'amount', width: 1.2 },
        { label: 'Collections (LKR)', value: (row) => row.qualifyingCollections, format: 'amount', width: 1.25 },
        { label: 'Target (LKR)', value: (row) => row.targetAmount, format: 'amount', width: 1.2 },
        { label: 'Rate / tier', value: (row) => row.applicableRateOrTier },
        { label: 'Commission (LKR)', value: (row) => row.commissionEarned, format: 'amount', width: 1.25 },
      ])],
    };
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-3">
          <p>{extractErrorMessage(error) || 'Could not load the commission report.'}</p>
          <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
        </div>
      )}
      {/* Period Selector, Approval Controls & Export */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-primary" />
            Period:
          </span>
          <Picker
            aria-label="Commission period"
            value={selectedPeriodId}
            onChange={(e) => {
              onSelectPeriod(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 text-xs font-bold rounded-lg border border-slate-200 bg-slate-50 text-slate-800"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.startDate.slice(0, 10)} – {p.endDate.slice(0, 10)}) · {financeReview ? stateLabel[commissionReviewState(p)] : p.status}
              </option>
            ))}
          </Picker>

          {activePeriod && (
            <Badge
              variant="outline"
              className={
                activePeriod.status === 'APPROVED'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold'
                  : activePeriod.status === 'PENDING_APPROVAL'
                    ? 'bg-amber-50 text-amber-700 border-amber-200 text-xs font-bold'
                    : 'bg-blue-50 text-blue-700 border-blue-200 text-xs font-bold'
              }
            >
              {financeReview && reviewState ? stateLabel[reviewState] : activePeriod.status}
              {financeReview
                ? report && (report.isSnapshot ? ' · Frozen snapshot' : ' · Live calculation')
                : report?.isSnapshot ? ' (Frozen Snapshot)' : ' (Live Calculation)'}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canApprove && activePeriod?.status === 'OPEN' && !canSubmit && (
            <p className="text-xs text-slate-600">Available for submission on {activePeriod.endDate.slice(0, 10)}.</p>
          )}
          {canApprove && activePeriod?.status === 'OPEN' && (
            <ConfirmButton
              type="button"
              size="sm"
              variant="outline"
              confirmTitle="Submit Commission Period for Approval?"
              confirmMessage={financeReview ? "Freeze the commission calculations for the entire period. The next step is approval. No journal is created." : "Freeze the commission calculations for this period and submit them for review."}
              confirmText="Submit for Approval"
              onConfirm={async () => { await submitPeriod.mutateAsync(activePeriod.id); }}
              disabled={!canSubmit || isSaving || !report || Boolean(error)}
              className="text-xs h-8 gap-1.5 border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              <Send className="h-3.5 w-3.5" />
              Submit for Approval
            </ConfirmButton>
          )}

          {canApprove && activePeriod?.status === 'PENDING_APPROVAL' && (
            <ConfirmButton
              type="button"
              size="sm"
              confirmTitle="Approve Period Commissions?"
              confirmMessage={financeReview ? "Finalize the frozen calculations for the entire period. No journal or payment is created." : "Approving permanently finalizes and locks all commission calculations for this period."}
              confirmText="Approve & Finalize"
              onConfirm={async () => { await approvePeriod.mutateAsync(activePeriod.id); }}
              disabled={isSaving || !report || Boolean(error)}
              className="text-xs h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve Commissions
            </ConfirmButton>
          )}

          <DocumentExportActions disabled={!report || isLoading || searching || Boolean(error)} load={loadExport} />
        </div>
      </div>

      {financeReview && reviewState && (
        <div className="rounded-lg border bg-card px-4 py-3 text-sm" aria-live="polite">
          {reviewState === 'in-progress' && 'Review the live calculation while the period is open.'}
          {reviewState === 'ready-to-submit' && 'Review the totals and employee breakdowns, then submit the full period for approval.'}
          {reviewState === 'ready-to-approve' && 'Review the frozen snapshot, then approve the full period. Search and role filters only change the employee list.'}
          {reviewState === 'approved' && 'This period is finalized. You can still open breakdowns and export the approved snapshot.'}
        </div>
      )}
      {financeReview && actionError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(actionError)}</p>}

      {/* Summary KPI Cards */}
      {reportSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="border border-slate-200/90 shadow-2xs bg-gradient-to-br from-emerald-50/50 via-white to-white">
            <CardContent className="p-4 sm:p-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Calculated Commissions
              </span>
              <div className="text-xl sm:text-2xl font-black text-emerald-700 font-mono mt-1">
                {formatCurrency(reportSummary.totalCommissionAmount)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {reportSummary.beneficiariesCount} staff earned commission {financeReview && 'in the full period'}
              </span>
            </CardContent>
          </Card>

          <Card className="border border-slate-200/90 shadow-2xs">
            <CardContent className="p-4 sm:p-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Qualifying Sales (No VAT)
              </span>
              <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-1">
                {formatCurrency(reportSummary.totalSalesVolume)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Order → Invoice & POS sales
              </span>
            </CardContent>
          </Card>

          <Card className="border border-slate-200/90 shadow-2xs">
            <CardContent className="p-4 sm:p-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Cleared Collections
              </span>
              <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-1">
                {formatCurrency(reportSummary.totalCollectionsVolume)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                Approved cash/bank & cleared cheques
              </span>
            </CardContent>
          </Card>

          <Card className="border border-slate-200/90 shadow-2xs bg-gradient-to-br from-primary/5 via-white to-white">
            <CardContent className="p-4 sm:p-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-amber-500" />
                Top Earner
              </span>
              {reportSummary.topEarner ? (
                <>
                  <div className="text-sm font-black text-slate-900 truncate mt-1">
                    {reportSummary.topEarner.userName}
                  </div>
                  <div className="text-xs font-bold text-primary font-mono">
                    {formatCurrency(reportSummary.topEarner.amount)}
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400 mt-1">No commissions earned yet</div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Search & Role Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <Input
            type="text"
            placeholder="Search employee name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-8.5 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-semibold shrink-0">Filter Role:</span>
          <Picker
            aria-label="Employee role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as 'ALL' | CommissionRoleCode);
              setPage(1);
            }}
            className="h-9 px-3 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800"
          >
            <option value="ALL">All Configured Roles</option>
            {COMMISSION_ROLES.map((r) => (
              <option key={r} value={r}>
                {COMMISSION_ROLE_LABELS[r]}
              </option>
            ))}
          </Picker>
        </div>
      </div>

      {financeReview && filtersActive && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>Employee filters do not change the period totals.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => {
            setSearch('');
            setRoleFilter('ALL');
            setPage(1);
          }}>Clear filters</Button>
        </div>
      )}

      {/* Report Table */}
      <Card className="border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table className="min-w-[950px]">
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="font-bold text-slate-700">Employee</TableHead>
                <TableHead className="font-bold text-slate-700">Role & Scope</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Qualifying Sales</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Cleared Collections</TableHead>
                <TableHead className="font-bold text-slate-700">Scenario</TableHead>
                <TableHead className="font-bold text-slate-700">Tier / Rate</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Commission Earned</TableHead>
                <TableHead className="text-right font-bold text-slate-700">Breakdown</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading || searching ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-400">
                    Calculating period commissions...
                  </TableCell>
                </TableRow>
              ) : financeReview && error ? null : reportItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-xs text-slate-400">
                    {financeReview ? (
                      <FinanceEmptyState compact title={filtersActive ? 'No employees match these filters' : 'No eligible employees in this period'}>
                        {filtersActive ? 'Clear the filters to see everyone in the period.' : 'Employees with an active commission scheme will appear here.'}
                      </FinanceEmptyState>
                    ) : 'No eligible employees with an active commission scheme found for this period.'}
                  </TableCell>
                </TableRow>
              ) : (
                reportItems.map((item) => (
                  <TableRow key={item.userId} className="hover:bg-slate-50/70">
                    <TableCell>
                      <div className="font-bold text-slate-900 text-xs">{item.userName}</div>
                      <span className="text-[10px] text-slate-400">
                        Effective from {item.effectiveStartDate}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px] w-fit">
                          {COMMISSION_ROLE_LABELS[item.roleCode] || item.roleCode}
                        </Badge>
                        <span className="text-[10px] text-slate-500">
                          {item.scopeType}
                          {item.areaName ? ` • ${item.areaName}` : ''}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-slate-900">
                      {formatCurrency(item.qualifyingSales)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-slate-900">
                      {formatCurrency(item.qualifyingCollections)}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-slate-700">
                      {item.scenarioUsed.replace(/_/g, ' ')}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">{item.applicableRateOrTier}</TableCell>
                    <TableCell className="text-right font-mono text-sm font-black text-emerald-700">
                      {formatCurrency(item.commissionEarned)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        aria-label={financeReview ? `View breakdown for ${item.userName}` : undefined}
                        onClick={() => setBreakdownItem(item)}
                        className="font-semibold text-primary gap-1"
                      >
                        <Eye className="h-3 w-3" />
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {reportMeta && reportMeta.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-600 bg-slate-50/40">
            <span>
              Page {reportMeta.page} of {reportMeta.totalPages} ({reportMeta.total} employees)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={page >= reportMeta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Breakdown Dialog */}
      {breakdownItem && (
        <Dialog open={Boolean(breakdownItem)} onOpenChange={() => setBreakdownItem(null)}>
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              Commission Calculation Breakdown
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {breakdownItem.userName} ({COMMISSION_ROLE_LABELS[breakdownItem.roleCode]}) •{' '}
              {activePeriod?.label}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Calculated Commission
                </span>
                <div className="text-2xl font-black font-mono text-emerald-400">
                  {formatCurrency(breakdownItem.commissionEarned)}
                </div>
              </div>
              <Badge className="bg-white/10 text-white border-white/20 text-xs">
                {breakdownItem.scenarioUsed.replace(/_/g, ' ')}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">
                  Qualifying Sales:
                </span>
                <p className="font-mono font-bold text-slate-800 text-sm">
                  {formatCurrency(breakdownItem.qualifyingSales)}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">
                  Cleared Collections:
                </span>
                <p className="font-mono font-bold text-slate-800 text-sm">
                  {formatCurrency(breakdownItem.qualifyingCollections)}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-blue-200/80 bg-blue-50/50 space-y-1.5 text-xs text-slate-700">
              <div className="flex items-center gap-1.5 font-bold text-blue-900">
                <Info className="h-4 w-4 text-blue-600" />
                Calculation Formula & Explanation
              </div>
              <p className="leading-relaxed">{breakdownItem.explanation}</p>
              {breakdownItem.targetAmount > 0 && (
                <p className="text-[11px] text-blue-800">
                  Target Resolved: {formatCurrency(breakdownItem.targetAmount)} (Source:{' '}
                  {breakdownItem.targetSource})
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" size="sm" onClick={() => setBreakdownItem(null)}>
              Close
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  );
}
