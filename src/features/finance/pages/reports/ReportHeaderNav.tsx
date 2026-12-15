import { Link, useLocation, type LinkProps } from 'react-router-dom';
import { ArrowLeft, TrendingUp, Scale, FileSpreadsheet, BookOpen, Receipt, Layers } from 'lucide-react';
import { buildEntryNavigationState, getOriginalReturnTo, getReturnLabel } from '../../../../utils/navigationContext';
import { cn } from '../../../../utils/cn';
import { useAuth } from '../../../../hooks/useAuth';

interface ReportTab {
  name: string;
  path: string;
  icon: any;
}

const REPORT_TABS: ReportTab[] = [
  { name: 'Monthly Audit', path: '/finance/reports/monthly-audit', icon: Layers },
  { name: 'P&L Statement', path: '/finance/reports/pnl', icon: TrendingUp },
  { name: 'Balance Sheet', path: '/finance/reports/balance-sheet', icon: Scale },
  { name: 'Trial Balance', path: '/finance/reports/trial-balance', icon: FileSpreadsheet },
  { name: 'General Ledger', path: '/finance/reports/general-ledger', icon: BookOpen },
  { name: 'VAT Summary', path: '/finance/reports/vat', icon: Receipt },
];

type ReportNavigationState = { hubSearch?: string; hubPath?: string; reportSource?: { path: string; label: string } };

export const reportHubPath = (search?: string, basePath = '/finance/reports') =>
  search ? `${basePath}?${new URLSearchParams({ q: search })}` : basePath;

export const reportTabState = (hubSearch?: string, basePath = '/finance/reports') => ({
  hubSearch,
  hubPath: basePath,
  returnTo: reportHubPath(hubSearch, basePath),
});

const backClass = 'inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground';

export function ReportLedgerLink({
  accountId, startDate, endDate, ...props
}: Omit<LinkProps, 'to' | 'state'> & { accountId: string; startDate: string; endDate: string }) {
  const location = useLocation();
  const state = location.state as ReportNavigationState | null;
  const reportSource = {
    path: location.pathname + location.search,
    label: REPORT_TABS.find((tab) => tab.path === location.pathname)?.name ?? 'report',
  };
  return <Link {...props} to={`/finance/reports/general-ledger?${new URLSearchParams({ accountId, startDate, endDate })}`} state={{ hubSearch: state?.hubSearch, hubPath: state?.hubPath, reportSource, returnTo: reportSource.path, financeParentState: reportTabState(state?.hubSearch, state?.hubPath) }} />;
}

export function ReportJournalLink(props: LinkProps) {
  const location = useLocation();
  const label = REPORT_TABS.find((tab) => tab.path === location.pathname)?.name ?? 'report';
  return <Link {...props} state={{ ...buildEntryNavigationState(location, label), financeParentState: location.state }} />;
}

export function ReportHeaderNav() {
  const location = useLocation();
  const { rawUser } = useAuth();
  const state = location.state as ReportNavigationState | null;
  const returnTo = getOriginalReturnTo(location.state);
  const financeParent = returnTo?.startsWith('/finance/') && !returnTo.startsWith('/finance/reports');
  const defaultHubBase =
    rawUser?.role === 'DIRECTOR' || rawUser?.role === 'MANAGER'
      ? '/reports/finance'
      : '/finance/reports';
  const hubBase = state?.hubPath || defaultHubBase;

  return (
    <div className="finance-report-navigation pb-2 border-b border-border/60 print:hidden">
      <div className="flex flex-wrap gap-2">
        {state?.reportSource && (
          <Link to={state.reportSource.path} state={reportTabState(state.hubSearch, hubBase)} className={backClass}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {state.reportSource.label}
          </Link>
        )}
        {!state?.reportSource && financeParent && returnTo && (
          <Link to={returnTo} className={backClass}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {getReturnLabel(location.state, 'previous screen')}
          </Link>
        )}
        <Link to={reportHubPath(state?.hubSearch, hubBase)} className={backClass}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Reports Hub
        </Link>
      </div>

      {/* Quick Switch Tabs */}
      <nav className="finance-segmented finance-report-tabs" aria-label="Financial reports">
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = location.pathname === tab.path;
          return (
            <Link
              key={tab.path}
              to={isActive ? location.pathname + location.search : tab.path}
              state={isActive ? state : reportTabState(state?.hubSearch, hubBase)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap',
                isActive
                  ? 'bg-background text-foreground shadow-xs border border-border/50'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className={cn('h-3.5 w-3.5', isActive ? 'text-primary' : 'text-muted-foreground')} />
              <span>{tab.name}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
