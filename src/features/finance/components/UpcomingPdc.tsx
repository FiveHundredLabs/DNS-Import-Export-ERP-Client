import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePdcCheques } from '../../../api/finance/pdc/pdc.hooks';
import { formatCurrency } from '../../../utils/formatters';

const colombo = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' });
const dueDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function UpcomingPdc() {
  const [today, setToday] = useState(() => colombo.format(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setToday(colombo.format(new Date())), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const query = usePdcCheques({ view: 'IN_HAND', startDate: today, page: 1, limit: 5 });
  return (
    <section aria-label="Upcoming PDCs" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-900">Next cheques due</h2>
      {query.isPending ? <p role="status">Loading cheques…</p> : query.isError ? (
        <button className="text-sm text-rose-700" onClick={() => void query.refetch()}>
          Couldn’t load cheques. Retry
        </button>
      ) : !query.data.items.length ? (
        <p className="mt-1 text-sm text-slate-500">No cheques in hand due today or later.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {query.data.items.map((item) => {
            const date = item.chequeDate.slice(0, 10);
            const customer = item.customer;
            return (
              <li key={item.id}>
                <Link to={'/finance/ar/pdc-vault?search=' + encodeURIComponent(item.chequeNumber)}
                  className="flex items-center gap-3 py-2 text-sm hover:bg-slate-50">
                  <time dateTime={date} className="w-24 shrink-0 text-xs font-semibold text-indigo-700">
                    {date === today ? 'Due today' : dueDate.format(new Date(date))}
                  </time>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {customer?.displayName || customer?.companyName || customer?.name || item.voucher?.partyName || 'Unknown customer'}
                    </span>
                    <span className="block break-words text-xs text-slate-500">#{item.chequeNumber} · {item.drawerBank}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatCurrency(Number(item.amount))}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
