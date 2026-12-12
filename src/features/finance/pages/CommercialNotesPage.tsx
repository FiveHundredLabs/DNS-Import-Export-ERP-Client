import { useSearchParams, useLocation } from 'react-router-dom';
import { CustomerCreditNotesPage } from './ar/CustomerCreditNotesPage';
import { SupplierDebitNotesPage } from './ap/SupplierDebitNotesPage';
import { PageHeader } from '../../../components/common/PageHeader';
import { Badge } from '../../../components/ui/badge';
import { cn } from '../../../utils/cn';
import { RotateCcw, Undo2 } from 'lucide-react';

interface CommercialNotesPageProps {
  defaultTab?: 'credit' | 'debit';
}

export function CommercialNotesPage({ defaultTab }: CommercialNotesPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const location = useLocation();
  const queryTab = searchParams.get('tab');
  const activeTab = queryTab === 'credit' || queryTab === 'debit' ? queryTab : defaultTab ?? 'credit';
  const handleTabChange = (tab: 'credit' | 'debit') => setSearchParams({ tab }, { state: location.state });

  return (
    <div className="space-y-4 w-full pb-16" data-testid="commercial-notes-desk">
      {/* Canonical Page Header */}
      <PageHeader
        title={activeTab === 'credit' ? 'Customer Credit Notes' : 'Supplier Debit Notes (Purchase Returns)'}
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          activeTab === 'credit'
            ? { label: 'Income & Collections', href: '/finance/income' }
            : { label: 'Expenses & Payables', href: '/finance/expense' },
          { label: activeTab === 'credit' ? 'Customer Credit Notes (AR)' : 'Supplier Debit Notes (AP)' },
        ]}
        backUrl={activeTab === 'credit' ? '/finance/income' : '/finance/expense'}
        badge={
          activeTab === 'credit' ? (
            <Badge variant="outline" className="text-xs font-medium bg-primary/10 text-primary border-primary/20">
              AR Returns & Revenue Reversal
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-medium bg-rose-50 text-rose-800 border-rose-300">
              Accounts Payable
            </Badge>
          )
        }
      />

      {/* Uniform Segmented Desk Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 border-b border-border/60">
        <div className="finance-segmented w-fit">
          <button
            type="button"
            onClick={() => handleTabChange('credit')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              activeTab === 'credit'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <RotateCcw className="h-3.5 w-3.5 text-primary" />
            <span>Customer Credit Notes (AR)</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('debit')}
            className={cn(
              'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap',
              activeTab === 'debit'
                ? 'bg-background text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Undo2 className="h-3.5 w-3.5 text-amber-600" />
            <span>Supplier Debit Notes (AP)</span>
          </button>
        </div>

        <div className="text-xs text-muted-foreground hidden sm:block font-medium">
          {activeTab === 'credit'
            ? 'Accounts Receivable: Sales returns, allowances & revenue reversals'
            : 'Accounts Payable: Purchase returns, vendor debits & inventory credits'}
        </div>
      </div>

      {/* Render Active View */}
      {activeTab === 'credit' ? (
        <CustomerCreditNotesPage hideTopSwitcher />
      ) : (
        <SupplierDebitNotesPage hideTopSwitcher />
      )}
    </div>
  );
}
