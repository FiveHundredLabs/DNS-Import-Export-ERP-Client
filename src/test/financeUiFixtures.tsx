import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { suppliersApi } from '../api/suppliers/suppliers.api';
import { coaApi, journalsApi, openingBalancesApi, type FinanceAccount, type FinanceCategory } from '../api/finance';

const manager = { id: 'finance-manager', name: 'Finance Manager', role: 'FINANCE_MANAGER' } as const;

export const financeManagerAuth = {
  currentUser: manager,
  user: manager,
  role: manager.role,
  isAuthenticated: true,
  isInitializing: false,
  hasPermission: () => true,
  canAccessRoute: () => true,
};

export function renderFinance(ui: ReactElement, entry = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

function category(id: string, code: string, name: string, rootClass: FinanceCategory['rootClass'], parentId: string | null): FinanceCategory {
  return { id, code, name, rootClass, parentId, sortOrder: 0, isSystem: true, isActive: true };
}

export const categories = [
  category('assets', '1000', 'Assets', 'ASSET', null),
  category('current', '1001', 'Current Assets', 'ASSET', 'assets'),
  category('fixed', '1500', 'Non-Current Assets', 'ASSET', 'assets'),
  category('liabilities', '2000', 'Liabilities', 'LIABILITY', null),
  category('current-liabilities', '2001', 'Current Liabilities', 'LIABILITY', 'liabilities'),
  category('expenses', '5000', 'Expenses', 'EXPENSE', null),
];

function account(code: string, name: string, categoryId: string): FinanceAccount {
  const group = categories.find((entry) => entry.id === categoryId)!;
  return {
    id: `acc-${code}`, code, name, categoryId, category: group,
    normalBalance: group.rootClass === 'LIABILITY' ? 'CREDIT' : 'DEBIT',
    currency: 'LKR', isActive: true, isSystem: true, description: null, currentBalance: '0',
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
  };
}

export const financeAccounts = [
  account('1010', 'Bank Account', 'current'),
  account('1020', 'Accounts Receivable', 'current'),
  account('1510', 'Fixed Asset', 'fixed'),
  account('2010', 'Accounts Payable', 'current-liabilities'),
  account('6010', 'Depreciation Expense', 'expenses'),
  account('6020', 'Logistics Expense', 'expenses'),
  account('6030', 'Operating Expense', 'expenses'),
];

export function stubFinanceReads(accounts = financeAccounts, categoryList = categories) {
  vi.spyOn(suppliersApi, 'list').mockResolvedValue({ data: [], meta: { total: 0, page: 1, pageSize: 100, totalPages: 0 } });
  vi.spyOn(coaApi, 'getAccounts').mockResolvedValue(accounts);
  vi.spyOn(coaApi, 'getCategories').mockResolvedValue(categoryList);
  vi.spyOn(journalsApi, 'list').mockResolvedValue([]);
  vi.spyOn(openingBalancesApi, 'list').mockResolvedValue([]);
}
