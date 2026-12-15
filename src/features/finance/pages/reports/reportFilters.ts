import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export type ReportPeriod = 'TODAY' | 'THIS_MONTH' | 'THIS_QUARTER' | 'THIS_YEAR' | 'CUSTOM';

export interface DateFilterState {
  preset: ReportPeriod;
  startDate: string;
  endDate: string;
}

export const reportToday = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date());

export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validRange({ startDate, endDate }: Pick<DateFilterState, 'startDate' | 'endDate'>) {
  return isDate(startDate) && isDate(endDate) && startDate <= endDate;
}

export function reportPeriod(preset: Exclude<ReportPeriod, 'CUSTOM'>): DateFilterState {
  const endDate = reportToday();
  const year = endDate.slice(0, 4);
  const month = Number(endDate.slice(5, 7));
  const quarterStart = String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0');
  const starts = { TODAY: endDate, THIS_MONTH: endDate.slice(0, 7) + '-01', THIS_QUARTER: `${year}-${quarterStart}-01`, THIS_YEAR: year + '-01-01' };
  return { preset, startDate: starts[preset], endDate };
}

export function useReportParams() {
  const location = useLocation();
  const navigate = useNavigate();
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(location.search);
    Object.entries(changes).forEach(([key, value]) => {
      if (value === null) next.delete(key);
      else next.set(key, value);
    });
    navigate({ search: next.toString() }, { replace: true, state: location.state, preventScrollReset: true });
  };
  return [new URLSearchParams(location.search), update] as const;
}

export function useReportPeriod(preset: 'THIS_MONTH' | 'THIS_YEAR' = 'THIS_MONTH') {
  const [params, update] = useReportParams();
  const defaults = reportPeriod(preset);
  const dateFilter: DateFilterState = {
    preset: (params.get('preset') as ReportPeriod | null) ?? (params.has('startDate') || params.has('endDate') ? 'CUSTOM' : defaults.preset),
    startDate: params.get('startDate') ?? defaults.startDate,
    endDate: params.get('endDate') ?? defaults.endDate,
  };
  const setDateFilter = (filter: DateFilterState) =>
    update({ ...filter, page: null, priorStart: null, priorEnd: null });
  return [dateFilter, setDateFilter] as const;
}

export function useReportData<T>(request: (() => Promise<T>) | null) {
  const [result, setResult] = useState<{ request: () => Promise<T>; data?: T; error?: true }>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setResult(undefined); setAttempt((value) => value + 1); }, []);
  useEffect(() => {
    if (!request) return;
    let active = true;
    request().then(
      (data) => { if (active) setResult({ request, data }); },
      () => { if (active) setResult({ request, error: true }); },
    );
    return () => { active = false; };
  }, [request, attempt]);

  const current = request && result?.request === request ? result : undefined;
  return { data: current?.data, error: current?.error === true, loading: Boolean(request && !current), retry };
}

export function comparisonAccounts<T extends { accountId: string; code: string; amount: number }>(
  current: T[] = [],
  prior: T[] = [],
) {
  const accounts = new Map(prior.map((item) => [item.accountId, { ...item, amount: 0 }]));
  current.forEach((item) => accounts.set(item.accountId, item));
  return [...accounts.values()].sort((left, right) => left.code.localeCompare(right.code));
}
