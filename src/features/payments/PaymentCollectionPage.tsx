import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export function PaymentCollectionPage() {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const { role } = useAuth();
  const customerId = params.get('customerId');
  const financeUser = role === 'FINANCE_MANAGER' || role === 'FINANCE_OFFICER';
  const destination = new URLSearchParams();

  if (financeUser) {
    if (customerId) destination.set('customerId', customerId);
    if (params.get('type') === 'other') destination.set('type', 'other');
    if (params.get('method') === 'cheque') destination.set('method', 'cheque');
    return <Navigate to={{ pathname: '/finance/receipts/new', search: destination.toString() }} state={state} replace />;
  }

  if (customerId) {
    for (const name of ['invoiceId', 'amount']) {
      const value = params.get(name);
      if (value) destination.set(name, value);
    }
  }
  return (
    <Navigate
      to={{
        pathname: customerId ? `/payments/collect/${encodeURIComponent(customerId)}` : '/payments/collect',
        search: destination.toString(),
      }}
      state={state}
      replace
    />
  );
}
