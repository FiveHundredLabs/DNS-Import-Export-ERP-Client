import { SupplierManagementPage } from '../../suppliers/SupplierManagementPage';
import { FinanceLink } from '../components/FinanceLink';

export function SuppliersPage() {
  return (
    <SupplierManagementPage renderDetailActions={(supplierId) => (
      <FinanceLink fromLabel="Supplier Accounts" to={`/finance/expense?${new URLSearchParams({ tab: 'bills', supplierId })}`}>
        View unpaid bills
      </FinanceLink>
    )} />
  );
}

export default SuppliersPage;
