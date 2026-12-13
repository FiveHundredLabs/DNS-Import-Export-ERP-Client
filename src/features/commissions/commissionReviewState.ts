import type { CommissionPeriodRecord } from '../../api/commissions/commissions.types';

export function commissionReviewState(period: CommissionPeriodRecord) {
  if (period.status === 'APPROVED') return 'approved';
  if (period.status === 'PENDING_APPROVAL') return 'ready-to-approve';

  // Commission eligibility is checked against the UTC date by the API.
  return period.endDate.slice(0, 10) <= new Date().toISOString().slice(0, 10)
    ? 'ready-to-submit'
    : 'in-progress';
}
