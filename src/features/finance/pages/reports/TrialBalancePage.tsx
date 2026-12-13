import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useCallback } from 'react';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { ReportHeaderNav, ReportLedgerLink } from './ReportHeaderNav';
import { isDate, reportToday, useReportData, useReportParams } from './reportFilters';
import { Input } from '../../../../components/ui/input';
import { DocumentExportActions } from '../../../../components/common/DocumentExportActions';
import { trialBalanceDocument } from '../../services/financeExportDocuments';
import { formatCurrency } from '../../../../utils/formatters';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { TableLoadingSkeleton } from '../../../../components/common/LoadingSkeleton';

export function TrialBalancePage() {
  const { getTrialBalance } = useFinanceLedger('none');
  const [params, update] = useReportParams();
  const asOfDate = params.get('asOf') ?? reportToday();
  const valid = isDate(asOfDate);
  const request = useCallback(() => getTrialBalance(asOfDate), [getTrialBalance, asOfDate]);
  const { data: report, loading, error, retry } = useReportData(valid ? request : null);

  return (
    <div className="space-y-6">
      {/* Back and Report Navigation Bar */}
      <ReportHeaderNav />

      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Trial Balance Statement</h1>
            <Badge variant="outline" className="bg-primary-light text-primary-text border-primary-border text-xs">
              General Ledger Verification
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Review posted debit and credit balances through the selected date. Open an account to see its ledger entries.
          </p>
        </div>
      </div>

      {/* Date Filter & Export Bar */}
      <div className="finance-report-toolbar rounded-lg border bg-card p-3 print:hidden">
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
          As of date
          <Input type="date" value={asOfDate} onChange={(event) => update({ asOf: event.target.value })} className="w-40" />
        </label>
        <DocumentExportActions disabled={loading || !report} load={() => trialBalanceDocument(report!)} />
      </div>
      {!valid && <p role="alert" className="text-sm text-destructive">Choose a valid as-of date.</p>}

      {error ? (
        <FinanceEmptyState title="Could not load the trial balance">
          <button type="button" onClick={retry} className="font-medium text-primary hover:underline">Retry report</button>
        </FinanceEmptyState>
      ) : loading ? (
        <TableLoadingSkeleton rows={10} cols={5} />
      ) : report && report.items.length === 0 ? (
        <FinanceEmptyState title="No trial balance accounts">Choose a different reporting date to review posted balances.</FinanceEmptyState>
      ) : report ? (
        <>
          {/* Balancing Status Badge */}
          <Card
            className={`p-4 border ${
              report?.isBalanced
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-rose-50/70 border-rose-200 text-rose-950'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                    report?.isBalanced ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white animate-pulse'
                  }`}
                >
                  {report?.isBalanced ? <CheckCircle2 className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">
                      {report?.isBalanced
                        ? 'Debit and credit totals match'
                        : 'Trial Balance Imbalance Detected'}
                    </span>
                    <Badge
                      className={`${
                        report?.isBalanced
                          ? 'bg-emerald-200 text-emerald-900 border-none'
                          : 'bg-rose-200 text-rose-900 border-none'
                      } text-xs font-semibold`}
                    >
                      {report?.isBalanced ? 'Balanced' : `Imbalance: ${formatCurrency(report?.discrepancy || 0)}`}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Total Debits ({formatCurrency(report?.totalDebit || 0)}) · Total Credits (
                    {formatCurrency(report?.totalCredit || 0)})
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Trial Balance Table */}
          <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto w-full">
              <table className="w-full min-w-[800px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Account Code</th>
                    <th className="px-4 py-3">Account Title</th>
                    <th className="px-4 py-3">Classification</th>
                    <th className="px-4 py-3 text-right">Debit Balance (LKR)</th>
                    <th className="px-4 py-3 text-right">Credit Balance (LKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {report?.items.map((item) => (
                    <tr key={item.accountId} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-3 tabular-nums font-semibold text-primary-text">{item.code}</td>
                      <td className="px-4 py-3 font-semibold">
                        <ReportLedgerLink accountId={item.accountId} startDate={asOfDate.slice(0, 4) + '-01-01'} endDate={asOfDate} className="text-primary hover:underline">{item.name}</ReportLedgerLink>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200 text-xs capitalize">
                          {item.accountClass.toLowerCase()}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">
                        {item.debit > 0 ? formatCurrency(item.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">
                        {item.credit > 0 ? formatCurrency(item.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900">
                  <tr>
                    <td colSpan={3} className="px-4 py-3.5 uppercase tracking-wider">
                      Total Trial Balance
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-sm font-semibold text-indigo-950">
                      {formatCurrency(report?.totalDebit || 0)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-sm font-semibold text-indigo-950">
                      {formatCurrency(report?.totalCredit || 0)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
