import type { FinanceAccount } from '../../api/finance';

export function isCashOrBankAccount(account: FinanceAccount): boolean {
  return account.code !== '1018' && (
    account.code === '1010' ||
    account.code === '1040' ||
    (account.category?.rootClass === 'ASSET' && /\bbank\b|\bcash\b/i.test(account.category.name))
  );
}
