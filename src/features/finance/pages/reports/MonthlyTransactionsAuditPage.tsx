import { Fragment, useCallback } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { DocumentExportActions } from '../../../../components/common/DocumentExportActions';
import { TableLoadingSkeleton } from '../../../../components/common/LoadingSkeleton';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { Select } from '../../../../components/ui/select';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { journalAuditDocument } from '../../services/financeExportDocuments';
import { ReportHeaderNav, ReportJournalLink } from './ReportHeaderNav';
import { reportToday, useReportData, useReportParams } from './reportFilters';

const statusLabels: Record<string, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending approval',
  POSTED: 'Posted',
  VOIDED: 'Reversed',
  CLEARED: 'Cleared',
};
const statusLabel = (status: string) => statusLabels[status] ?? status.replace(/_/g, ' ');

export function MonthlyTransactionsAuditPage() {
  const { getAuditJournals } = useFinanceLedger('none');
  const [params, update] = useReportParams();
  const month = params.get('month') ?? reportToday().slice(0, 7);
  const origin = params.get('origin') ?? '';
  const status = params.get('status') ?? '';
  const source = params.get('source') ?? '';
  const search = params.get('q') ?? '';
  const expanded = params.get('journal');
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const request = useCallback(() => {
    const [year, monthNumber] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    return getAuditJournals(`${month}-01`, `${month}-${lastDay}T23:59:59.999Z`);
  }, [getAuditJournals, month]);
  const { data, loading, error, retry } = useReportData(valid ? request : null);
  const journals = data ?? [];
  const originJournals = journals.filter((journal) => !origin || (origin === 'MANUAL') === (journal.source === 'MANUAL'));
  const sources = [...new Set(originJournals.map((journal) => journal.source))].sort();
  const query = search.trim().toLowerCase();
  const matching = originJournals.filter((journal) =>
    (!status || journal.status === status) && (!source || journal.source === source) && (!query || [
      journal.entryNumber, journal.description, journal.reference,
      ...journal.lines.flatMap((line) => [line.accountCode, line.accountName, line.description]),
    ].some((value) => value?.toLowerCase().includes(query))),
  );
  const filtersActive = Boolean(origin || status || source || search);
  const clearFilters = () => update({ origin: null, status: null, source: null, q: null, journal: null });

  return (
    <div className="space-y-6">
      <ReportHeaderNav />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Monthly Transactions &amp; Double-Entry Audit</h1>
          <p className="mt-1 text-sm text-muted-foreground">Find journals for a month and inspect their debit and credit lines.</p>
        </div>
        <DocumentExportActions
          disabled={!data || !matching.length}
          load={() => journalAuditDocument(matching, month, [
            ['Origin', origin ? origin.toLowerCase() : null],
            ['Status', status ? statusLabel(status) : null],
            ['Source', source || null],
            ['Search', search.trim()],
          ])}
        />
      </header>

      <div className="finance-report-toolbar rounded-lg border bg-card p-3">
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
          Month
          <Input type="month" className="w-44" value={month} onChange={(event) => update({ month: event.target.value, source: null, journal: null })} />
        </label>
        <Select aria-label="Journal origin" className="w-32" searchable={false} value={origin} onChange={(event) => update({ origin: event.target.value || null, source: null, journal: null })}>
          <option value="">All origins</option>
          <option value="AUTOMATED">Automated</option>
          <option value="MANUAL">Manual</option>
        </Select>
        <Select aria-label="Journal status" className="w-40" searchable={false} value={status} onChange={(event) => update({ status: event.target.value || null, journal: null })}>
          <option value="">All statuses</option>
          {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
        <Select aria-label="Journal source" className="w-44" value={source} onChange={(event) => update({ source: event.target.value || null, journal: null })}>
          <option value="">All sources</option>
          {source && !sources.some((value) => value === source) && <option value={source}>{source.replace(/_/g, ' ')}</option>}
          {sources.map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
        </Select>
        <div className="relative w-60 max-w-full">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search journals" value={search} onChange={(event) => update({ q: event.target.value || null, journal: null })} placeholder="Voucher, reference, or account" className="pl-9" />
        </div>
        {filtersActive && <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
      </div>

      {!valid ? <p role="alert" className="text-sm text-destructive">Choose a valid month.</p>
        : error ? <FinanceEmptyState title="Could not load monthly journals"><Button variant="outline" onClick={retry}>Retry report</Button></FinanceEmptyState>
        : loading ? <TableLoadingSkeleton rows={8} cols={7} />
        : !matching.length ? <FinanceEmptyState title={filtersActive ? 'No journals match these filters' : 'No journals for this month'}>{filtersActive ? 'Clear filters or choose another month.' : 'Choose another month to review journal activity.'}</FinanceEmptyState>
        : (
          <Card className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap justify-between gap-2 border-b px-4 py-3 text-sm">
              <span className="font-semibold">Journals · {month}</span>
              <span className="text-muted-foreground">{matching.length} of {journals.length} journals · Expand a row for line details</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[765px] text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-3">Voucher</th><th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Description and reference</th><th className="px-3 py-3">Source</th>
                    <th className="px-3 py-3">Status</th><th className="px-3 py-3 text-right">Debit (LKR)</th><th className="px-3 py-3 text-right">Credit (LKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {matching.map((journal) => {
                    const isExpanded = expanded === journal.id;
                    return (
                      <Fragment key={journal.id}>
                        <tr className="hover:bg-muted/40">
                          <td className="px-3 py-3">
                            <button type="button" aria-expanded={isExpanded} onClick={() => update({ journal: isExpanded ? null : journal.id })} className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-primary hover:underline">
                              {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                              {journal.entryNumber}
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">{formatDate(journal.date)}</td>
                          <td className="px-3 py-3">
                            {journal.description}
                            {journal.reference && <div className="break-all text-xs text-muted-foreground">{journal.reference}</div>}
                          </td>
                          <td className="px-3 py-3 text-xs">{journal.source.replace(/_/g, ' ')}</td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <Badge variant="outline" className={journal.status === 'POSTED' ? 'border-emerald-200 text-emerald-700' : journal.status === 'VOIDED' ? 'border-rose-200 text-rose-700' : 'border-amber-200 text-amber-800'}>
                              {statusLabel(journal.status)}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{formatCurrency(journal.totalDebit)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{formatCurrency(journal.totalCredit)}</td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-muted/30">
                            <td colSpan={7} className="p-4">
                              <div className="mb-3 flex items-center justify-between gap-2">
                                <h2 className="text-sm font-semibold">Journal lines</h2>
                                <ReportJournalLink to={`/finance/journal/new?id=${encodeURIComponent(journal.id)}`} className="font-medium text-primary hover:underline">Open journal voucher</ReportJournalLink>
                              </div>
                              <table className="w-full border bg-card text-sm">
                                <thead className="border-b text-xs text-muted-foreground">
                                  <tr><th className="p-2">Account</th><th className="p-2 text-right">Debit (LKR)</th><th className="p-2 text-right">Credit (LKR)</th></tr>
                                </thead>
                                <tbody className="divide-y">
                                  {journal.lines.map((line) => (
                                    <tr key={line.id}>
                                      <td className="p-2">{line.accountCode} {line.accountName}{line.description && <div className="text-xs text-muted-foreground">{line.description}</div>}</td>
                                      <td className="p-2 text-right tabular-nums">{line.debit ? formatCurrency(line.debit) : '—'}</td>
                                      <td className="p-2 text-right tabular-nums">{line.credit ? formatCurrency(line.credit) : '—'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
    </div>
  );
}
