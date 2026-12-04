import { useState, useEffect, useCallback } from 'react';
import {
  Account,
  Supplier,
  JournalEntry,
  CreateAccountDTO,
  CreateSupplierDTO,
  CreateJournalEntryDTO,
  ProfitLossReport,
  BalanceSheetReport,
  TrialBalanceReport,
  GeneralLedgerAccountReport,
  VatReport,
  DateRangeFilter,
} from '../api/types';
import {
  coaApi,
  FinanceAccount,
  journalsApi,
  JournalEntry as ApiJournalEntry,
  reportsApi,
} from '../../../api/finance';
import { suppliersApi } from '../../../api/suppliers/suppliers.api';
import type { Supplier as ApiSupplier } from '../../../api/suppliers/suppliers.types';
import { isRequestCanceled } from '../../../api/client';
import { toast } from 'sonner';

function mapFinanceAccountToAccount(acc: FinanceAccount): Account {
  const rootClass = (acc.category?.rootClass || 'ASSET') as Account['accountClass'];
  return {
    id: acc.id,
    code: acc.code,
    name: acc.name,
    classification: rootClass,
    accountClass: rootClass,
    accountType: acc.category?.name || rootClass,
    accountSubClass:
      rootClass === 'ASSET'
        ? 'CURRENT_ASSET'
        : rootClass === 'LIABILITY'
        ? 'CURRENT_LIABILITY'
        : rootClass === 'EQUITY'
        ? 'EQUITY'
        : rootClass === 'INCOME'
        ? 'REVENUE'
        : 'OPERATING_EXPENSE',
    accountSubType: acc.category?.name || '',
    description: acc.description || undefined,
    isSystem: acc.isSystem,
    isActive: acc.isActive,
    parentId: acc.categoryId,
    currentBalance: Number(acc.currentBalance ?? 0),
    currency: acc.currency || 'LKR',
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
  };
}

function mapApiSupplier(s: ApiSupplier): Supplier {
  return {
    id: s.id,
    code: s.supplierCode || '',
    name: s.name,
    contactPerson: s.contactPerson || '',
    email: s.email || '',
    phone: s.phone || '',
    address: s.address || undefined,
    taxNumber: s.taxNumber || undefined,
    vatNumber: s.vatNumber || undefined,
    bankName: s.bankName || undefined,
    bankBranch: s.bankBranch || undefined,
    bankAccountNumber: s.bankAccountNo || undefined,
    bankSwiftCode: s.bankSwiftCode || undefined,
    paymentTerms: s.paymentTerms || 'NET_30',
    status: s.status,
    balance: 0,
    currency: 'LKR',
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function mapApiJournal(je: ApiJournalEntry): JournalEntry {
  return {
    id: je.id,
    entryNumber: je.entryNumber,
    date: je.transactionDate.slice(0, 10),
    reference: je.sourceId || undefined,
    description: je.description || '',
    source: (je.sourceType || 'MANUAL') as JournalEntry['source'],
    status: je.status as JournalEntry['status'],
    lines: (je.lines || []).map((l) => ({
      id: l.id,
      accountId: l.accountId,
      accountCode: l.account?.code || '',
      accountName: l.account?.name || '',
      description: l.description || undefined,
      debit: Number(l.debit ?? 0),
      credit: Number(l.credit ?? 0),
    })),
    totalDebit: Number(je.totalDebit ?? 0),
    totalCredit: Number(je.totalCredit ?? 0),
    createdBy: 'system',
    createdAt: je.createdAt,
  };
}

export function useFinanceLedger() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    try {
      const realAccounts = await coaApi.getAccounts({ limit: 100 });
      const mapped = (realAccounts || []).map(mapFinanceAccountToAccount);
      setAccounts(mapped);
      return mapped;
    } catch (err: unknown) {
      if (isRequestCanceled(err)) return [];
      const msg = err instanceof Error ? err.message : 'Failed to fetch accounts';
      setError(msg);
      return [];
    }
  }, []);

  const fetchSuppliers = useCallback(async (query?: string) => {
    try {
      const res = await suppliersApi.list({ search: query, limit: 100 });
      const mapped = (res.data || []).map(mapApiSupplier);
      setSuppliers(mapped);
      return mapped;
    } catch (err: unknown) {
      if (isRequestCanceled(err)) return [];
      const msg = err instanceof Error ? err.message : 'Failed to fetch suppliers';
      setError(msg);
      return [];
    }
  }, []);

  const fetchJournals = useCallback(async () => {
    try {
      const data = await journalsApi.list({ limit: 100 });
      const mapped = (data || []).map(mapApiJournal);
      setJournals(mapped);
      return mapped;
    } catch (err: unknown) {
      if (isRequestCanceled(err)) return [];
      const msg = err instanceof Error ? err.message : 'Failed to fetch journals';
      setError(msg);
      return [];
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([fetchAccounts(), fetchSuppliers(), fetchJournals()]);
    } finally {
      setLoading(false);
    }
  }, [fetchAccounts, fetchSuppliers, fetchJournals]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Account actions
  const createAccount = async (dto: CreateAccountDTO): Promise<Account> => {
    const created = await coaApi.createAccount({
      code: dto.code,
      name: dto.name,
      categoryId: dto.parentId || '',
      description: dto.description,
    });
    const mapped = mapFinanceAccountToAccount(created);
    await fetchAccounts();
    toast.success(`Account ${mapped.code} - ${mapped.name} created successfully`);
    return mapped;
  };

  const updateAccount = async (
    id: string,
    dto: Partial<CreateAccountDTO> & { isActive?: boolean },
  ): Promise<Account> => {
    const updated = await coaApi.updateAccount(id, {
      name: dto.name,
      categoryId: dto.parentId,
      description: dto.description,
      isActive: dto.isActive,
    });
    const mapped = mapFinanceAccountToAccount(updated);
    await fetchAccounts();
    toast.success(`Account ${mapped.code} updated`);
    return mapped;
  };

  const deleteAccount = async (id: string): Promise<void> => {
    await coaApi.deleteAccount(id);
    await fetchAccounts();
    toast.success('Account deleted successfully');
  };

  // Supplier actions
  const createSupplier = async (dto: CreateSupplierDTO): Promise<Supplier> => {
    const created = await suppliersApi.create({
      supplierCode: dto.code,
      name: dto.name,
      contactPerson: dto.contactPerson || dto.name,
      email: dto.email,
      phone: dto.phone || '',
      address: dto.address,
      taxNumber: dto.taxNumber,
      vatNumber: dto.vatNumber,
      paymentTerms: dto.paymentTerms,
    });
    const mapped = mapApiSupplier(created);
    await fetchSuppliers();
    toast.success(`Supplier ${mapped.name} registered`);
    return mapped;
  };

  const updateSupplier = async (id: string, dto: Partial<CreateSupplierDTO>): Promise<Supplier> => {
    const updated = await suppliersApi.update(id, {
      supplierCode: dto.code,
      name: dto.name,
      contactPerson: dto.contactPerson,
      email: dto.email,
      phone: dto.phone,
      address: dto.address,
      taxNumber: dto.taxNumber,
      vatNumber: dto.vatNumber,
      paymentTerms: dto.paymentTerms,
    });
    const mapped = mapApiSupplier(updated);
    await fetchSuppliers();
    toast.success(`Supplier ${mapped.name} updated`);
    return mapped;
  };

  const deleteSupplier = async (id: string): Promise<void> => {
    await suppliersApi.delete(id);
    await fetchSuppliers();
    toast.success('Supplier removed');
  };

  // Journal entry actions
  const postJournalEntry = async (dto: CreateJournalEntryDTO): Promise<JournalEntry> => {
    const payload = {
      transactionDate: dto.date,
      description: dto.description,
      lines: dto.lines.map((l) => ({
        accountId: l.accountId,
        debit: l.debit,
        credit: l.credit,
        description: l.description,
      })),
    };
    const entry =
      dto.status === 'DRAFT'
        ? await journalsApi.createDraft(payload)
        : await journalsApi.postDirect(payload);
    const mapped = mapApiJournal(entry);
    await Promise.all([fetchJournals(), fetchAccounts()]);
    return mapped;
  };

  const approveJournalEntry = async (id: string, _approverName?: string): Promise<JournalEntry> => {
    const entry = await journalsApi.postDraft(id);
    const mapped = mapApiJournal(entry);
    await Promise.all([fetchJournals(), fetchAccounts()]);
    return mapped;
  };

  const voidJournalEntry = async (id: string, reason?: string): Promise<JournalEntry> => {
    const entry = await journalsApi.reverse(id, { reversalReason: reason || 'Voided by user' });
    const mapped = mapApiJournal(entry);
    await Promise.all([fetchJournals(), fetchAccounts()]);
    return mapped;
  };

  const correctAndReissueJournalEntry = async (
    id: string,
    reason: string,
  ): Promise<{ original: JournalEntry; replacement: JournalEntry }> => {
    const origApi = await journalsApi.getById(id);
    const reversedApi = await journalsApi.reverse(id, { reversalReason: reason });
    const replacementApi = await journalsApi.createDraft({
      transactionDate: origApi.transactionDate.slice(0, 10),
      description: `[Correction of ${origApi.entryNumber}] ${origApi.description}`,
      lines: origApi.lines.map((l) => ({
        accountId: l.accountId,
        debit: Number(l.debit),
        credit: Number(l.credit),
        description: l.description || undefined,
      })),
    });
    await Promise.all([fetchJournals(), fetchAccounts()]);
    return {
      original: mapApiJournal(reversedApi),
      replacement: mapApiJournal(replacementApi),
    };
  };

  const createReclassificationEntry = async (params: {
    originalEntryId: string;
    lineIndex: number;
    targetAccountId: string;
    amount?: number;
    reason: string;
    date?: string;
  }): Promise<JournalEntry> => {
    const origApi = await journalsApi.getById(params.originalEntryId);
    const line = origApi.lines[params.lineIndex];
    if (!line) {
      throw new Error('Selected journal line not found for reclassification');
    }
    const debitAmt = Number(line.debit ?? 0);
    const creditAmt = Number(line.credit ?? 0);
    const reclassAmount = params.amount ?? Math.max(debitAmt, creditAmt);
    const isDebit = debitAmt > 0;
    const entry = await journalsApi.postDirect({
      transactionDate: params.date || new Date().toISOString().slice(0, 10),
      description: `Reclassification of ${origApi.entryNumber}: ${params.reason}`,
      lines: [
        {
          accountId: params.targetAccountId,
          debit: isDebit ? reclassAmount : 0,
          credit: isDebit ? 0 : reclassAmount,
          description: params.reason,
        },
        {
          accountId: line.accountId,
          debit: isDebit ? 0 : reclassAmount,
          credit: isDebit ? reclassAmount : 0,
          description: `Reclassified from ${line.account.code}`,
        },
      ],
    });
    await Promise.all([fetchJournals(), fetchAccounts()]);
    return mapApiJournal(entry);
  };

  const getProfitLoss = async (dateRange?: DateRangeFilter): Promise<ProfitLossReport> => {
    const res = await reportsApi.getProfitLoss({
      startDate: dateRange?.startDate,
      endDate: dateRange?.endDate,
    });
    return {
      dateRange: {
        start: res.period.startDate || dateRange?.startDate || '',
        end: res.period.endDate || dateRange?.endDate || '',
      },
      revenueItems: res.revenue.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalRevenue: Number(res.revenue.total),
      cogsItems: res.cogs.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalCogs: Number(res.cogs.total),
      grossProfit: Number(res.grossProfit),
      expenseItems: res.operatingExpenses.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalOperatingExpenses: Number(res.operatingExpenses.total),
      netOperatingProfit: Number(res.netProfit),
    };
  };

  const getBalanceSheet = async (asOfDate?: string): Promise<BalanceSheetReport> => {
    const res = await reportsApi.getBalanceSheet({ asAtDate: asOfDate });
    const totalAssets = Number(res.assets.totalAssets);
    const totalLiabilities = Number(res.liabilities.totalLiabilities);
    const totalEquity = Number(res.equity.totalEquity);
    return {
      asOfDate: res.asAtDate,
      currentAssets: res.assets.currentAssets.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalCurrentAssets: Number(res.assets.currentAssets.total),
      nonCurrentAssets: res.assets.nonCurrentAssets.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalNonCurrentAssets: Number(res.assets.nonCurrentAssets.total),
      totalAssets,
      currentLiabilities: res.liabilities.currentLiabilities.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalCurrentLiabilities: Number(res.liabilities.currentLiabilities.total),
      longTermLiabilities: res.liabilities.nonCurrentLiabilities.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      totalLongTermLiabilities: Number(res.liabilities.nonCurrentLiabilities.total),
      totalLiabilities,
      equityItems: res.equity.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.amount),
      })),
      retainedEarnings: Number(res.equity.unclosedNetIncome),
      totalEquity,
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
      isBalanced: res.isBalanced,
      discrepancy: Number(res.variance ?? 0),
    };
  };

  const getTrialBalance = async (asOfDate?: string): Promise<TrialBalanceReport> => {
    const res = await reportsApi.getTrialBalance({ asAtDate: asOfDate });
    return {
      asOfDate: res.asAtDate,
      items: res.rows.map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        name: r.accountName,
        accountClass: r.rootClass as TrialBalanceReport['items'][number]['accountClass'],
        accountSubClass: 'CURRENT_ASSET',
        debit: Number(r.netDebit),
        credit: Number(r.netCredit),
      })),
      totalDebit: Number(res.grandNetDebit),
      totalCredit: Number(res.grandNetCredit),
      isBalanced: res.isBalanced,
      discrepancy: Number(res.variance ?? 0),
    };
  };

  const getGeneralLedger = async (
    accountId: string,
    dateRange?: DateRangeFilter,
  ): Promise<GeneralLedgerAccountReport> => {
    const res = await reportsApi.getGeneralLedger({
      accountId,
      startDate: dateRange?.startDate,
      endDate: dateRange?.endDate,
    });
    return {
      account: {
        id: res.account.id,
        code: res.account.code,
        name: res.account.name,
        classification: (res.account.category?.rootClass || 'ASSET') as Account['accountClass'],
        accountClass: (res.account.category?.rootClass || 'ASSET') as Account['accountClass'],
        accountType: res.account.category?.name || 'ASSET',
        accountSubClass: 'CURRENT_ASSET',
        accountSubType: res.account.category?.name || '',
        isSystem: false,
        isActive: true,
        currentBalance: Number(res.closingBalance),
        currency: 'LKR',
        createdAt: '',
        updatedAt: '',
      },
      dateRange: {
        start: dateRange?.startDate || '',
        end: dateRange?.endDate || '',
      },
      openingBalance: Number(res.openingBalance),
      closingBalance: Number(res.closingBalance),
      totalDebits: Number(res.totalDebit),
      totalCredits: Number(res.totalCredit),
      transactions: res.lines.map((l) => ({
        journalId: l.id,
        entryNumber: l.entryNumber,
        date: l.transactionDate.slice(0, 10),
        reference: l.referenceNumber || undefined,
        description: l.description || '',
        source: l.sourceType as GeneralLedgerAccountReport['transactions'][number]['source'],
        debit: Number(l.debit),
        credit: Number(l.credit),
        runningBalance: Number(l.runningBalance),
      })),
    };
  };

  const getVatSummary = async (dateRange?: DateRangeFilter): Promise<VatReport> => {
    const res = await reportsApi.getVatSummary({
      startDate: dateRange?.startDate,
      endDate: dateRange?.endDate,
    });
    return {
      dateRange: {
        start: res.period.startDate || dateRange?.startDate || '',
        end: res.period.endDate || dateRange?.endDate || '',
      },
      taxableSales: 0,
      vatCollected: Number(res.outputVat.netOutputVat),
      vatPaidOnPurchases: Number(res.inputVat.netInputVat),
      netVatPayable: Number(res.netVatPayable),
      transactions: [],
    };
  };

  return {
    accounts,
    suppliers,
    journals,
    loading,
    error,
    refreshAll,
    fetchAccounts,
    fetchSuppliers,
    fetchJournals,
    createAccount,
    updateAccount,
    deleteAccount,
    createSupplier,
    updateSupplier,
    deleteSupplier,
    postJournalEntry,
    approveJournalEntry,
    voidJournalEntry,
    correctAndReissueJournalEntry,
    createReclassificationEntry,
    getProfitLoss,
    getBalanceSheet,
    getTrialBalance,
    getGeneralLedger,
    getVatSummary,
  };
}
