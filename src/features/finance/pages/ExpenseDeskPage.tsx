import { Navigate, useSearchParams } from 'react-router-dom';
import { CreditCard, Plus } from 'lucide-react';
import { SupplierBillSettlementPage } from './ap/SupplierDisbursementsPage';
import { VendorBillCostingPage } from './ap/VendorBillCostingPage';
import { PageHeader } from '../../../components/common/PageHeader';
import { FinanceLink } from '../components/FinanceLink';

interface ExpenseDeskPageProps {
  defaultTab?: 'voucher' | 'costing';
}

export function ExpenseDeskPage({ defaultTab }: ExpenseDeskPageProps) {
  const [searchParams] = useSearchParams();
  const isCosting = searchParams.get('tab') === 'costing' || defaultTab === 'costing';

  if (isCosting) return <VendorBillCostingPage />;
  if (searchParams.get('view') === 'registry') return <Navigate to="/finance/cash-book?type=payment" replace />;

  return (
    <div className="w-full space-y-4 pb-12" data-testid="unified-expense-desk">
      <PageHeader
        title="Expenses & Payables"
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Expenses & Payables' },
        ]}
        backUrl="/finance"
        actions={
          <FinanceLink fromLabel="Expenses & Payables" to="/finance/cash-book?type=payment&view=new">
            <Plus className="h-4 w-4" /> Record expense
          </FinanceLink>
        }
      />

      <section className="finance-entry-panel min-w-0" aria-labelledby="supplier-bill-payments">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-100 p-2.5 text-indigo-700"><CreditCard className="size-5" /></div>
            <div>
              <h2 id="supplier-bill-payments" className="font-semibold">Supplier bill payments</h2>
              <p className="text-sm text-muted-foreground">Select a supplier to see open bills and record a payment.</p>
            </div>
          </div>
          <FinanceLink variant="outline" fromLabel="Expenses & Payables" to="/finance/cash-book?type=payment">
            Payment vouchers
          </FinanceLink>
        </div>
        <SupplierBillSettlementPage embedded />
      </section>
    </div>
  );
}
