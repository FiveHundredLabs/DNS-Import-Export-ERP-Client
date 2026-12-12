import { FinanceEmptyState } from '../../components/FinanceEmptyState';
import { Select } from '../../../../components/ui/select';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGetPaginated, extractErrorMessage } from '../../../../api/client';
import type {
  JournalEntry,
  JournalSourceType,
} from '../../../../api/finance/journals/journals.types';
import { PaginationControls } from '../../../../components/common/PaginationControls';
import { formatCurrency, formatDate } from '../../../../utils/formatters';

const sources = [
  ['POS_SALE', 'POS sales and voids'],
  ['POS_REFUND', 'POS refunds'],
  ['EXPENSE_VOUCHER', 'POS cash-outs'],
  ['POS_SHIFT_VARIANCE', 'POS cash variances'],
  ['WARRANTY_REPLACEMENT', 'Warranty replacements'],
] as const satisfies ReadonlyArray<[JournalSourceType, string]>;

export function ShowroomPostingRegister() {
  const [source, setSource] = useState<JournalSourceType>('POS_SALE');
  const [page, setPage] = useState(1);
  const journals = useQuery({
    queryKey: ['finance', 'journals', 'showroom', source, page],
    queryFn: ({ signal }) =>
      apiGetPaginated<JournalEntry>('/finance/journals/showroom', {
        params: { sourceType: source, limit: 20, page },
        signal,
      }),
  });

  return (
    <section className="space-y-4" aria-label="POS and warranty journals">
      <label className="flex items-center gap-3 text-sm">
        Journal source
        <Select
          className="rounded border p-2"
          value={source}
          onChange={(event) => {
            const selected = sources.find(
              ([key]) => key === event.target.value,
            );
            if (selected) {
              setSource(selected[0]);
              setPage(1);
            }
          }}
        >
          {sources.map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      {journals.isPending && <p role="status">Loading journals…</p>}
      {journals.isError && (
        <p role="alert">{extractErrorMessage(journals.error)}</p>
      )}
      {journals.data?.data.length === 0 && <FinanceEmptyState title="No journals for this source">Choose another journal source or check again after the next POS or warranty posting.</FinanceEmptyState>}
      {journals.data && journals.data.data.length > 0 && (
        <div className="overflow-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="p-2">Journal</th>
                <th className="p-2">Date</th>
                <th className="p-2">Description</th>
                <th className="p-2">Debits</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {journals.data.data.map((row) => (
                <tr className="border-t" key={row.id}>
                  <td className="p-2 font-mono">{row.entryNumber}</td>
                  <td className="p-2">{formatDate(row.transactionDate)}</td>
                  <td className="p-2">{row.description}</td>
                  <td className="p-2">
                    {formatCurrency(
                      (row.lines ?? []).reduce(
                        (sum, line) => sum + Number(line.debit ?? 0),
                        0,
                      ),
                    )}
                  </td>
                  <td className="p-2">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {journals.data && journals.data.meta.total > 20 && (
        <PaginationControls
          currentPage={page}
          pageSize={20}
          totalItems={journals.data.meta.total}
          onPageChange={setPage}
          label="journals"
        />
      )}
    </section>
  );
}
