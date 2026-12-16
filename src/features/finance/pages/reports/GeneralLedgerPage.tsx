import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useCallback } from 'react';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { CoaTreeSelect } from '../../components/CoaTreeSelect';
import { ReportDateFilterBar } from './ReportDateFilterBar';
import { ledgerDocument } from '../../services/financeExportDocuments';
import { ReportHeaderNav, ReportJournalLink } from './ReportHeaderNav';
import { useReportData, useReportParams, useReportPeriod, validRange } from './reportFilters';
import { Button } from '../../../../components/ui/button';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import { BookOpen } from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { TableLoadingSkeleton, CardGridSkeleton } from '../../../../components/common/LoadingSkeleton';

export function GeneralLedgerPage() {
  const [params, update] = useReportParams();
  const { accounts, getGeneralLedger, loading: accountsLoading, error: accountsError } = useFinanceLedger('accounts');
  const selectedAccountId = params.get('accountId') || accounts.find((account) => account.code === '1020')?.id || accounts[0]?.id || '';
  const [dateFilter, setDateFilter] = useReportPeriod('THIS_YEAR');
  const { startDate, endDate } = dateFilter;
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1);
  const reportRequest = useCallback(
    () => getGeneralLedger(selectedAccountId, { startDate, endDate }, false, page),
    [getGeneralLedger, selectedAccountId, startDate, endDate, page],
  );
  const { data: report, loading, error: reportError, retry } = useReportData(
    selectedAccountId && validRange(dateFilter) ? reportRequest : null,
  );
  const pagination = report?.pagination;
  const total = pagination?.total ?? report?.transactions.length ?? 0;
  const totalPages = Math.max(1, pagination?.pageSize ? Math.ceil(total / pagination.pageSize) : 1);
  const first = pagination && report?.transactions.length ? (page - 1) * pagination.pageSize + 1 : 0;

  return (
    <div className="space-y-6">
      {/* Back and Report Navigation Bar */}
      <ReportHeaderNav />

      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">General Ledger Explorer</h1>
            <Badge variant="outline" className="bg-primary-light text-primary-text border-primary-border text-xs">
              Account Transaction Statement
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Audit individual account statements with opening balances, chronological journal postings, and running balances.
          </p>
        </div>
      </div>

      {/* Account Selector & Date Filter Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-4">
          <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Select General Ledger Account</label>
          <CoaTreeSelect
            accounts={accounts}
            value={selectedAccountId}
            onChange={(acc) => update({ accountId: acc.id, page: null })}
            placeholder="Select Account..."
          />
        </div>

        <div className="lg:col-span-8">
          <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Statement Date Range</label>
          <ReportDateFilterBar
            filter={dateFilter}
            onChange={setDateFilter}
            exportDisabled={loading || !report}
            exportDocument={async () => ledgerDocument(await getGeneralLedger(selectedAccountId, dateFilter, true))}
          />
        </div>
      </div>

      {/* Account Balance Summary Cards & Transactions Table */}
      {loading || (accountsLoading && !selectedAccountId) ? (
        <div className="space-y-6">
          <CardGridSkeleton count={4} />
          <TableLoadingSkeleton rows={8} cols={7} />
        </div>
      ) : reportError || (accountsError && !selectedAccountId) ? (
        <FinanceEmptyState title="Could not load the general ledger">
          {reportError && <Button variant="outline" onClick={retry}>Retry report</Button>}
        </FinanceEmptyState>
      ) : !selectedAccountId ? (
        <FinanceEmptyState title="No ledger accounts available">Add an account in Chart of Accounts before viewing its transactions.</FinanceEmptyState>
      ) : report ? (
        <>
          {report && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4 border-slate-200">
                <span className="text-xs font-medium text-slate-500">Opening Balance</span>
                <div className="mt-2 text-xl font-semibold text-slate-800 font-mono tabular-nums">
                  {formatCurrency(report.openingBalance)}
                </div>
                <span className="text-xs text-slate-400">Prior to {dateFilter.startDate}</span>
              </Card>

              <Card className="p-4 border-slate-200">
                <span className="text-xs font-medium text-slate-500">Total Period Debits</span>
                <div className="mt-2 text-xl font-semibold text-primary font-mono tabular-nums">
                  {formatCurrency(report.totalDebits)}
                </div>
              </Card>

              <Card className="p-4 border-slate-200">
                <span className="text-xs font-medium text-slate-500">Total Period Credits</span>
                <div className="mt-2 text-xl font-semibold text-slate-700 font-mono tabular-nums">
                  {formatCurrency(report.totalCredits)}
                </div>
              </Card>

              <Card className="p-4 border-slate-200 bg-primary-light/40 border-primary-border/40">
                <span className="text-xs font-medium text-indigo-900">Closing Balance</span>
                <div className="mt-2 text-xl font-semibold text-indigo-950 font-mono tabular-nums">
                  {formatCurrency(report.closingBalance)}
                </div>
                <span className="text-xs text-primary font-medium">As of {dateFilter.endDate}</span>
              </Card>
            </div>
          )}

          {/* Chronological Transactions Table */}
          <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 px-6 py-3 flex items-center justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold text-slate-800">
                  {report.account.code} — {report.account.name}
                </span>
              </div>
              <span className="text-xs text-slate-500">
                {total} journal lines in period
              </span>
            </div>

            <div className="overflow-x-auto w-full">
              <table className="w-full min-w-[940px] text-left text-[13px] tabular-nums">
                <thead className="border-b border-slate-200 bg-slate-50 text-[12.5px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap" aria-sort="descending">Date</th>
                    <th className="px-4 py-3 whitespace-nowrap">Voucher #</th>
                    <th className="px-4 py-3 whitespace-nowrap">Source</th>
                    <th className="px-4 py-3 whitespace-nowrap">Description & Reference</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Debit (LKR)</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Credit (LKR)</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {/* Transactions */}
                  {report?.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400"><FinanceEmptyState title={total ? "No journal lines on this page" : "No journal lines in this date range"} compact /></td>
                    </tr>
                  ) : (
                    report?.transactions.map((t, idx) => (
                      <tr key={`${t.journalId}-${idx}`} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(t.date)}</td>
                        <td className="px-4 py-3 whitespace-nowrap font-mono font-semibold tabular-nums">
                          <ReportJournalLink to={`/finance/journal/new?id=${encodeURIComponent(t.journalId)}`} className="text-primary hover:underline">
                            {t.entryNumber}
                          </ReportJournalLink>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className="font-mono text-xs bg-slate-50 font-medium">
                            {t.source.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{t.description}</div>
                          {t.reference && (
                            <div className="font-mono text-xs text-slate-400">Ref: {t.reference}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-primary tabular-nums">
                          {t.debit > 0 ? formatCurrency(t.debit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-slate-700 tabular-nums">
                          {t.credit > 0 ? formatCurrency(t.credit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(t.runningBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                  {/* Opening Balance Row */}
                  {page === totalPages && <tr className="bg-slate-50/50 font-medium text-slate-500 italic">
                    <td className="px-4 py-2.5">{dateFilter.startDate}</td>
                    <td className="px-4 py-2.5">—</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className="text-xs font-medium">
                        OPENING
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">Opening balance brought forward</td>
                    <td className="px-4 py-2.5 text-right">—</td>
                    <td className="px-4 py-2.5 text-right">—</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {formatCurrency(report?.openingBalance || 0)}
                    </td>
                  </tr>}

                </tbody>
                <tfoot className="border-t-2 border-slate-300 bg-slate-50 text-[13px] font-semibold text-slate-900">
                  <tr>
                    <td colSpan={4} className="px-4 py-3.5">
                      Closing Balance as of {dateFilter.endDate}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-primary tabular-nums">
                      {formatCurrency(report?.totalDebits || 0)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-slate-800 tabular-nums">
                      {formatCurrency(report?.totalCredits || 0)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm text-indigo-950 font-semibold tabular-nums">
                      {formatCurrency(report?.closingBalance || 0)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {(totalPages > 1 || page > 1) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
                <p className="text-xs text-muted-foreground">
                  {first ? `Showing ${first}–${first + report.transactions.length - 1} of ${total} journal lines` : `${total} journal lines`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => update({ page: String(Math.min(page - 1, totalPages)) })}>Previous page</Button>
                  <span className="text-xs">Page {page} of {totalPages}</span>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => update({ page: String(page + 1) })}>Next page</Button>
                </div>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
