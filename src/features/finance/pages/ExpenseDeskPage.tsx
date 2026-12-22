import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { SupplierAdvancesPage, SupplierBillSettlementPage } from './ap/SupplierDisbursementsPage';
import { VendorBillCostingPage } from './ap/VendorBillCostingPage';
import { VoucherForm, VoucherRegistry } from './CashBookPage';
import { PageHeader } from '../../../components/common/PageHeader';
import { FinanceLink } from '../components/FinanceLink';

interface ExpenseDeskPageProps {
  defaultTab?: 'voucher' | 'costing';
}

const payments = '/finance/expense';

export function ExpenseDeskPage({ defaultTab }: ExpenseDeskPageProps) {
  const [params] = useSearchParams();
  const tab = params.get('tab') ?? (params.get('view') === 'registry' ? 'vouchers' : 'bills');
  const freight = tab === 'freight';
  const creating = !freight && params.get('view') === 'new';
  const tabParams = new URLSearchParams(params);
  tabParams.delete('view');
  tabParams.set('tab', tab);
  const tabUrl = `${payments}?${tabParams}`;
  const formParams = new URLSearchParams(tabParams);
  formParams.set('view', 'new');

  if (tab === 'costing' || defaultTab === 'costing') return <VendorBillCostingPage />;

  return (
    <div className="w-full space-y-4 pb-12" data-testid="unified-expense-desk">
      <PageHeader title={freight ? 'Pay freight' : creating ? 'Record expense' : 'Expenses & Payables'}
        breadcrumbs={[
          { label: 'Finance', href: '/finance' },
          { label: 'Expenses & Payables', href: creating ? tabUrl : undefined },
          ...(creating ? [{ label: 'Record expense' }] : []),
        ]}
        backUrl={freight ? payments : creating ? tabUrl : '/finance'}
        backLabel={creating ? 'Expenses & Payables' : undefined}
        actions={!creating && tab === 'vouchers' && (
          <FinanceLink fromLabel="Expenses & Payables" to={`${payments}?${formParams}`}>
            <Plus className="h-4 w-4" /> Record expense
          </FinanceLink>
        )}
      />

      {creating ? (
        <VoucherForm type="PAYMENT" registry={`${payments}?tab=vouchers`} />
      ) : (
        <>
          <nav className="finance-segmented w-fit" aria-label="Payables">
            {[
              ['bills', 'Supplier bill payments'],
              ['freight', 'Pay freight'],
              ['advances', 'Supplier advances'],
              ['vouchers', 'Expense vouchers'],
            ].map(([key, label]) => (
              <FinanceLink key={key} variant={tab === key ? 'default' : 'ghost'}
                aria-current={tab === key ? 'page' : undefined} to={`${payments}?tab=${key}`}>{label}</FinanceLink>
            ))}
          </nav>
          {freight ? <VoucherForm key="freight" type="PAYMENT" freight registry={`${payments}?tab=vouchers`} /> : tab === 'advances' ? <SupplierAdvancesPage embedded /> : tab === 'vouchers' ? <VoucherRegistry type="PAYMENT" /> : (
            <section className="finance-entry-panel space-y-4" aria-label="Supplier bill payments">
              <SupplierBillSettlementPage embedded />
            </section>
          )}
        </>
      )}
    </div>
  );
}
