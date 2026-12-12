import { FinanceEmptyState } from '../components/FinanceEmptyState';
import { useSearchParams } from 'react-router-dom';
import { useCommissionPeriods } from '../../../api/commissions/commissions.hooks';
import { extractErrorMessage } from '../../../api/client';
import { PageHeader } from '../../../components/common/PageHeader';
import { Button } from '../../../components/ui/button';
import { useAuth } from '../../../hooks/useAuth';
import { CommissionPeriodsAndTargetsTab } from '../../commissions/CommissionPeriodsAndTargetsTab';
import { CommissionReportTab } from '../../commissions/CommissionReportTab';
import { canReviewFinanceCommissions } from '../../../rules/permissions';

export function FinanceCommissionsPage() {
  const { role } = useAuth();
  const canReview = canReviewFinanceCommissions(role);
  const canEdit = role === 'MANAGER' || role === 'DIRECTOR';
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('periodId');
  const setSelectedId = (id: string) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('periodId', id);
      return next;
    }, { replace: true });
  };
  const periods = useCommissionPeriods(canReview);
  const items = periods.data ?? [];
  const periodId =
    items.find(({ id }) => id === selectedId)?.id ??
    items.find(({ status }) => status === 'PENDING_APPROVAL')?.id ??
    items.find(({ status }) => status === 'OPEN')?.id ??
    items[0]?.id ??
    '';
  const editing = canEdit && params.get('tab') === 'edit';

  if (!canReview)
    return <p role="alert">You do not have access to commission approvals.</p>;

  return (
    <section className="space-y-5">
      <PageHeader
        title="Commission Approvals"
        subtitle="Review calculations and approve completed commission periods."
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Commission Approvals' },
        ]}
      />
      {canEdit && (
        <nav aria-label="Commission workflow" className="flex flex-wrap gap-2">
          <Button
            variant={editing ? 'outline' : 'default'}
            onClick={() => setParams({})}
          >
            Review &amp; approve
          </Button>
          <Button
            variant={editing ? 'default' : 'outline'}
            onClick={() => setParams({ tab: 'edit' })}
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
      {periods.isSuccess &&
        (editing ? (
          <CommissionPeriodsAndTargetsTab
            periods={items}
            selectedPeriodId={periodId}
            onSelectPeriod={setSelectedId}
            canEditConfig
            canManageTargets
            allowCreatePeriod={false}
          />
        ) : items.length ? (
          <CommissionReportTab
            periods={items}
            selectedPeriodId={periodId}
            onSelectPeriod={setSelectedId}
            canApprove
          />
        ) : (
          <FinanceEmptyState title="No commission periods configured">Commission periods appear here when configured for review.</FinanceEmptyState>
        ))}
    </section>
  );
}
