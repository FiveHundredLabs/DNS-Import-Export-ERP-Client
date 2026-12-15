import { useCallback } from 'react';
import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { useFinanceLedger } from '../../hooks/useFinanceLedger';
import { vatDocument } from '../../services/financeExportDocuments';
import { formatCurrency } from '../../../../utils/formatters';
import { Card } from '../../../../components/ui/card';
import { CardGridSkeleton } from '../../../../components/common/LoadingSkeleton';
import { ReportDateFilterBar } from './ReportDateFilterBar';
import { ReportHeaderNav, ReportLedgerLink } from './ReportHeaderNav';
import { useReportData, useReportPeriod, validRange } from './reportFilters';

export function VatSummaryPage() {
  const { accounts, getVatSummary } = useFinanceLedger('accounts');
  const [period, setPeriod] = useReportPeriod();
  const { startDate, endDate } = period;
  const request = useCallback(() => getVatSummary({ startDate, endDate }), [getVatSummary, startDate, endDate]);
  const { data: report, loading, error, retry } = useReportData(validRange(period) ? request : null);
  const outputAccount = accounts.find((account) => account.code === report?.outputVat?.accountCode);
  const inputAccount = accounts.find((account) => account.code === report?.inputVat?.accountCode);

  return (
    <div className="space-y-6">
      <ReportHeaderNav />
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">VAT Summary</h1>
        <p className="mt-1 text-sm text-muted-foreground">Review posted VAT movements and the net ledger position for a period.</p>
      </header>
      <ReportDateFilterBar
        filter={period}
        onChange={setPeriod}
        exportDisabled={loading || !report}
        exportDocument={() => vatDocument(report!)}
      />
      {error ? (
        <FinanceEmptyState title="Could not load VAT summary">
          <button type="button" className="font-medium text-primary hover:underline" onClick={retry}>Retry report</button>
        </FinanceEmptyState>
      ) : loading ? <CardGridSkeleton count={3} /> : report && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="min-w-0 space-y-2 p-4">
              <h2 className="text-sm font-medium">Net output VAT</h2>
              <div className="break-words text-xl font-semibold tabular-nums">{formatCurrency(report.vatCollected)}</div>
              {report.outputVat && (
                <dl className="space-y-1 text-xs text-muted-foreground">
                  <div>Credits {formatCurrency(report.outputVat.credits)}</div>
                  <div>Debit adjustments {formatCurrency(report.outputVat.debits)}</div>
                </dl>
              )}
              {outputAccount && (
                <ReportLedgerLink accountId={outputAccount.id} startDate={startDate} endDate={endDate} className="text-sm font-medium text-primary hover:underline">
                  View output VAT ledger ({outputAccount.code})
                </ReportLedgerLink>
              )}
            </Card>
            <Card className="min-w-0 space-y-2 p-4">
              <h2 className="text-sm font-medium">Net input VAT</h2>
              <div className="break-words text-xl font-semibold tabular-nums">{formatCurrency(report.vatPaidOnPurchases)}</div>
              {report.inputVat && (
                <dl className="space-y-1 text-xs text-muted-foreground">
                  <div>Debits {formatCurrency(report.inputVat.debits)}</div>
                  <div>Credit adjustments {formatCurrency(report.inputVat.credits)}</div>
                </dl>
              )}
              {inputAccount && (
                <ReportLedgerLink accountId={inputAccount.id} startDate={startDate} endDate={endDate} className="text-sm font-medium text-primary hover:underline">
                  View input VAT ledger ({inputAccount.code})
                </ReportLedgerLink>
              )}
            </Card>
            <Card className="min-w-0 space-y-2 p-4">
              <h2 className="text-sm font-medium">Net VAT position</h2>
              <div className="break-words text-xl font-semibold tabular-nums">{formatCurrency(report.netVatPayable)}</div>
              <p className="text-xs text-muted-foreground">Net output less net input. A negative amount represents a net VAT credit.</p>
            </Card>
          </div>
          <p className="text-sm text-muted-foreground">Exports contain the ledger summary. Invoice-level filing schedules are unavailable in this report.</p>
        </>
      )}
    </div>
  );
}
