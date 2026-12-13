import type { CommissionPeriodRecord } from '../../api/commissions/commissions.types';

export function commissionReviewState(period: CommissionPeriodRecord) {
  if (period.status === 'APPROVED') return 'approved';
  if (period.status === 'PENDING_APPROVAL') return 'ready-to-approve';

  // Keep the Finance action state aligned with the API's Asia/Colombo business date.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  const todayInColombo = `${part('year')}-${part('month')}-${part('day')}`;

  return period.endDate.slice(0, 10) <= todayInColombo
    ? 'ready-to-submit'
    : 'in-progress';
}
