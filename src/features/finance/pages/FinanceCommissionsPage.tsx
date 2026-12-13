import { FinanceEmptyState } from '../components/FinanceEmptyState';
import { useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useCommissionPeriods } from '../../../api/commissions/commissions.hooks';
import { extractErrorMessage } from '../../../api/client';
import { PageHeader } from '../../../components/common/PageHeader';
import { Button } from '../../../components/ui/button';
import { useAuth } from '../../../hooks/useAuth';
import { CommissionPeriodsAndTargetsTab } from '../../commissions/CommissionPeriodsAndTargetsTab';
import { commissionReviewState } from '../../commissions/commissionReviewState';
import { CommissionReportTab } from '../../commissions/CommissionReportTab';
import { canReviewFinanceCommissions } from '../../../rules/permissions';

export function FinanceCommissionsPage() {
  const { role } = useAuth();
  const canReview = canReviewFinanceCommissions(role);
  const canEdit = role === 'MANAGER' || role === 'DIRECTOR';
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('periodId');
  const setSelectedId = (id: string) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('periodId', id);
      return next;
    }, { replace: true, state: location.state });
  };
  const periods = useCommissionPeriods(canReview);
  const items = periods.data ?? [];
  const periodId =
    items.find(({ id }) => id === selectedId)?.id ??
    items.find(({ status }) => status === 'PENDING_APPROVAL')?.id ??
    items.find((period) => commissionReviewState(period) === 'ready-to-submit')?.id ??
    items.find(({ status }) => status === 'OPEN')?.id ??
    items[0]?.id ??
    '';
  const editing = canEdit && params.get('tab') === 'edit';
  const missingRequestedPeriod = selectedId && periods.isSuccess && !items.some(({ id }) => id === selectedId);

  useEffect(() => {
    if (!selectedId && periodId) {
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set('periodId', periodId);
        return next;
      }, { replace: true, state: location.state });
    }
  }, [selectedId, periodId, setParams, location.state]);

  function setEditing(edit: boolean) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (edit) next.set('tab', 'edit');
      else next.delete('tab');
      return next;
    }, { state: location.state });
  }

  if (!canReview)
    return <p role="alert">You do not have access to commission approvals.</p>;

  return (
    <section className="space-y-5">
      <PageHeader
        title="Commission Approvals"
        subtitle="Review and finalize commission calculations. Submission and approval do not post to the General Ledger."
        backUrl="/finance" backLabel="Finance Overview"
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Commission Approvals' },
        ]}
      />
      {canEdit && (
        <nav aria-label="Commission workflow" className="flex flex-wrap gap-2">
          <Button
            variant={editing ? 'outline' : 'default'}
            aria-pressed={!editing}
            onClick={() => setEditing(false)}
          >
            Review &amp; approve
          </Button>
          <Button
            variant={editing ? 'default' : 'outline'}
            aria-pressed={editing}
            onClick={() => setEditing(true)}
          >
            Edit periods &amp; targets
          </Button>
        </nav>
      )}
      {periods.isPending && <p role="status">Loading commission periods…</p>}
      {periods.isError && (
        <div role="alert" className="flex items-center gap-3">
          <p>
            {extractErrorMessage(periods.error) ||
              'Could not load commission periods.'}
          </p>
          <Button variant="outline" onClick={() => void periods.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {missingRequestedPeriod && (
        <FinanceEmptyState title="Commission period unavailable"
          action={periodId && <Button onClick={() => setSelectedId(periodId)}>Open available periods</Button>}>
          The period in this link is no longer available.
        </FinanceEmptyState>
      )}
      {periods.isSuccess && !missingRequestedPeriod &&
        (editing && items.length ? (
          <CommissionPeriodsAndTargetsTab
            periods={items}
            selectedPeriodId={periodId}
            onSelectPeriod={setSelectedId}
            canEditConfig
            canManageTargets
            allowCreatePeriod={false}
            financeReview
          />
        ) : items.length ? (
          <CommissionReportTab
            key={periodId}
            periods={items}
            selectedPeriodId={periodId}
            onSelectPeriod={setSelectedId}
            canApprove
            financeReview
          />
        ) : (
          <FinanceEmptyState title="No commission periods configured">Commission periods appear here when configured for review.</FinanceEmptyState>
        ))}
    </section>
  );
}
