import { SupplierManagementPage } from '../../suppliers/SupplierManagementPage';
import { FinanceLink } from '../components/FinanceLink';
import { useAuth } from '../../../hooks/useAuth';
import { canAccessRoute } from '../../../rules/permissions';

export function SuppliersPage() {
  const { role } = useAuth();
  const canViewExpenses = Boolean(role && canAccessRoute(role, '/finance/expense'));

  return (
    <SupplierManagementPage
      renderDetailActions={
        canViewExpenses
          ? (supplierId) => (
              <FinanceLink
                fromLabel="Supplier Accounts"
                to={`/finance/expense?${new URLSearchParams({ tab: 'bills', supplierId })}`}
              >
                View unpaid bills
              </FinanceLink>
            )
          : undefined
      }
    />
  );
}

export default SuppliersPage;
