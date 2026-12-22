import type { FinanceAccount } from '../../api/finance';

export function isCashOrBankAccount(account: FinanceAccount): boolean {
  return account.code !== '1018' && (
    account.code === '1010' ||
    account.code === '1040' ||
    (account.category?.rootClass === 'ASSET' && /\bbank\b|\bcash\b/i.test(account.category.name))
  );
}


interface LedgerAccount {
  code: string;
  name: string;
  category?: { rootClass: string; name: string };
}

export function isBankAccount(account: LedgerAccount): boolean {
  return account.category?.rootClass === 'ASSET' &&
    !['1018', '1040'].includes(account.code) &&
    (['1010', '1015'].includes(account.code) ||
      /\bbank\b/i.test(`${account.name} ${account.category.name}`));
}

export function isCashAccount(account: LedgerAccount): boolean {
  return account.category?.rootClass === 'ASSET' &&
    account.code !== '1018' &&
    (['1010', '1040'].includes(account.code) ||
      (!isBankAccount(account) && /\bcash\b/i.test(`${account.name} ${account.category.name}`)));
}
