import { collectPages } from '../../../utils/collectPages';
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
  type JournalSourceType,
  reportsApi,
} from '../../../api/finance';
import { suppliersApi } from '../../../api/suppliers/suppliers.api';
import type { Supplier as ApiSupplier } from '../../../api/suppliers/suppliers.types';
import { isRequestCanceled } from '../../../api/client';
import { useAuth } from '../../../hooks/useAuth';
import { hasAnyRole, ROLE_ACCESS } from '../../../rules/permissions';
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
    protectedPostingWorkflow: acc.protectedPostingWorkflow,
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
    whatsappNumber: s.whatsappNumber || undefined,
    address: s.address || undefined,
    city: s.city || undefined,
    country: s.country || undefined,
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
  const lines = (je.lines || []).map((l) => ({
    id: l.id,
    accountId: l.accountId,
    accountCode: l.account?.code || '',
    accountName: l.account?.name || '',
    description: l.description || undefined,
    debit: Number(l.debit ?? 0),
    credit: Number(l.credit ?? 0),
  }));
  const computedDebit = lines.reduce((sum, l) => sum + l.debit, 0);
  const computedCredit = lines.reduce((sum, l) => sum + l.credit, 0);

  return {
    id: je.id,
    entryNumber: je.entryNumber,
    date: je.transactionDate.slice(0, 10),
    transactionTimestamp: je.transactionDate,
    reference: (je.sourceType === 'MANUAL' ? je.idempotencyKey : je.sourceId) || undefined,
    description: je.description || '',
    sourceDetails: je.sourceDetails,
    source: (je.sourceType || 'MANUAL') as JournalEntry['source'],
    status: je.status === 'REVERSED' ? 'VOIDED' : je.status as JournalEntry['status'],
    lines,
    totalDebit: je.totalDebit != null ? Number(je.totalDebit) : computedDebit,
    totalCredit: je.totalCredit != null ? Number(je.totalCredit) : computedCredit,
    createdBy: 'system',
    createdAt: je.createdAt,
  };
}

export function useFinanceLedger(
  initialLoad: 'all' | 'accounts' | 'none' = 'all',
  journalSourceType?: JournalSourceType,
  loadAllAccounts = false,
) {
  const { currentUser, isAuthenticated } = useAuth();
  const canViewFinanceLedger =
    isAuthenticated && Boolean(currentUser) && hasAnyRole(currentUser?.role, ROLE_ACCESS.financeLedger);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    if (!canViewFinanceLedger) {
      setAccounts([]);
      return [];
    }
    try {
      const limit = 100;
      const realAccounts = [...(await coaApi.getAccounts({ limit }) ?? [])];
      if (loadAllAccounts && realAccounts.length === limit) {
        const seenIds = new Set(realAccounts.map(({ id }) => id));
        for (let page = 2; ; page += 1) {
          const next = await coaApi.getAccounts({ page, limit }) ?? [];
          if (next.some(({ id }) => seenIds.has(id))) {
            throw new Error('The chart of accounts changed while loading. Refresh and try again.');
          }
          next.forEach(({ id }) => seenIds.add(id));
          realAccounts.push(...next);
          if (next.length < limit) break;
        }
      }
      const mapped = realAccounts.map(mapFinanceAccountToAccount);
      setAccounts(mapped);
      return mapped;
    } catch (err: unknown) {
      if (isRequestCanceled(err)) return [];
      const msg = err instanceof Error ? err.message : 'Failed to fetch accounts';
      setError(msg);
      return [];
    }
  }, [canViewFinanceLedger, loadAllAccounts]);

  const fetchSuppliers = useCallback(async (query?: string) => {
    if (!isAuthenticated) {
      setSuppliers([]);
      return [];
    }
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
  }, [isAuthenticated]);

  const fetchJournals = useCallback(async () => {
    if (!canViewFinanceLedger) {
      setJournals([]);
      return [];
    }
    try {
      const data = await journalsApi.list({ limit: 100, sourceType: journalSourceType });
      const mapped = (data || []).map(mapApiJournal);
      setJournals(mapped);
      return mapped;
    } catch (err: unknown) {
      if (isRequestCanceled(err)) return [];
      const msg = err instanceof Error ? err.message : 'Failed to fetch journals';
      setError(msg);
      return [];
    }
  }, [canViewFinanceLedger, journalSourceType]);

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
    if (initialLoad === 'all') {
      void refreshAll();
    } else if (initialLoad === 'accounts') {
      void fetchAccounts().finally(() => setLoading(false));
    }
  }, [initialLoad, refreshAll, fetchAccounts]);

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
      whatsappNumber: dto.whatsappNumber,
      address: dto.address || '',
      city: dto.city || '',
      country: dto.country || '',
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
      whatsappNumber: dto.whatsappNumber,
      address: dto.address,
      city: dto.city,
      country: dto.country,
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
    const { original, replacement } = await journalsApi.correctAndReissue(id, { reversalReason: reason });
    await Promise.all([fetchJournals(), fetchAccounts()]);
    return {
      original: mapApiJournal(original),
      replacement: mapApiJournal(replacement),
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
    const originalAmount = Math.max(debitAmt, creditAmt);
    const reclassAmount = params.amount ?? originalAmount;
    if (!Number.isFinite(reclassAmount) || reclassAmount <= 0 || reclassAmount > originalAmount) {
      throw new Error('Enter an amount between zero and the original line amount.');
    }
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

  const getProfitLoss = useCallback(async (dateRange?: DateRangeFilter): Promise<ProfitLossReport> => {
    const res = await reportsApi.getProfitLoss({
      startDate: dateRange?.startDate,
      endDate: dateRange?.endDate,
    });
    return {
      dateRange: {
        start: res.startDate?.slice(0, 10) || dateRange?.startDate || '',
        end: res.endDate?.slice(0, 10) || dateRange?.endDate || '',
      },
      revenueItems: (res.revenue?.accounts ?? []).map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.netAmount ?? 0),
      })),
      totalRevenue: Number(res.revenue?.total ?? 0),
      cogsItems: (res.costOfGoodsSold?.accounts ?? []).map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.netAmount ?? 0),
      })),
      totalCogs: Number(res.costOfGoodsSold?.total ?? 0),
      grossProfit: Number(res.grossProfit ?? 0),
      expenseItems: (res.operatingExpenses?.accounts ?? []).map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.netAmount ?? 0),
      })),
      totalOperatingExpenses: Number(res.operatingExpenses?.total ?? 0),
      netOperatingProfit: Number(res.netProfit ?? 0),
    };
  }, []);

  const getBalanceSheet = useCallback(async (asOfDate?: string): Promise<BalanceSheetReport> => {
    const res = await reportsApi.getBalanceSheet({ asAtDate: asOfDate });
    const allAssets = (res.assets?.accounts ?? []).map((r) => ({
      accountId: r.accountId,
      code: r.accountCode,
      accountName: r.accountName,
      amount: Number(r.netAmount ?? 0),
    }));
    const currentAssets = allAssets.filter((a) => a.code < '1500');
    const nonCurrentAssets = allAssets.filter((a) => a.code >= '1500');

    const allLiabilities = (res.liabilities?.accounts ?? []).map((r) => ({
      accountId: r.accountId,
      code: r.accountCode,
      accountName: r.accountName,
      amount: Number(r.netAmount ?? 0),
    }));
    const currentLiabilities = allLiabilities.filter((l) => l.code < '2500');
    const longTermLiabilities = allLiabilities.filter((l) => l.code >= '2500');

    const totalAssets = Number(res.summary?.totalAssets ?? res.assets?.total ?? 0);
    const totalLiabilities = Number(res.summary?.totalLiabilities ?? res.liabilities?.total ?? 0);
    const totalEquity = Number(res.summary?.totalEquity ?? res.equity?.total ?? 0);
    return {
      asOfDate: res.asAtDate,
      currentAssets,
      totalCurrentAssets: currentAssets.reduce((s, a) => s + a.amount, 0),
      nonCurrentAssets,
      totalNonCurrentAssets: nonCurrentAssets.reduce((s, a) => s + a.amount, 0),
      totalAssets,
      currentLiabilities,
      totalCurrentLiabilities: currentLiabilities.reduce((s, l) => s + l.amount, 0),
      longTermLiabilities,
      totalLongTermLiabilities: longTermLiabilities.reduce((s, l) => s + l.amount, 0),
      totalLiabilities,
      equityItems: (res.equity?.accounts ?? []).map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        accountName: r.accountName,
        amount: Number(r.netAmount ?? 0),
      })),
      retainedEarnings: Number(res.equity?.unclosedNetIncome ?? 0),
      totalEquity,
      totalLiabilitiesAndEquity: Number(res.summary?.totalLiabilitiesAndEquity ?? totalLiabilities + totalEquity),
      isBalanced: res.summary?.isBalanced ?? true,
      discrepancy: Number(res.summary?.difference ?? 0),
    };
  }, []);

  const getTrialBalance = useCallback(async (asOfDate?: string): Promise<TrialBalanceReport> => {
    const res = await reportsApi.getTrialBalance({ asAtDate: asOfDate });
    return {
      asOfDate: res.asAtDate,
      items: (res.accounts ?? []).map((r) => ({
        accountId: r.accountId,
        code: r.accountCode,
        name: r.accountName,
        accountClass: r.rootClass as TrialBalanceReport['items'][number]['accountClass'],
        accountSubClass: 'CURRENT_ASSET',
        debit: Number(r.netDebit ?? 0),
        credit: Number(r.netCredit ?? 0),
      })),
      totalDebit: Number(res.summary?.netDebit ?? res.summary?.totalDebit ?? 0),
      totalCredit: Number(res.summary?.netCredit ?? res.summary?.totalCredit ?? 0),
      isBalanced: res.summary?.isBalanced ?? true,
      discrepancy: Number(res.summary?.difference ?? 0),
    };
  }, []);

  const getAuditJournals = useCallback(async (startDate: string, endDate: string) => {
    const fetchPage = (page: number) => journalsApi.listPage({ startDate, endDate, page, limit: 100, includeSourceDetails: true });
    const journals = await collectPages(await fetchPage(1), fetchPage, (entry) => entry.id);
    return journals.map(mapApiJournal);
  }, []);

  const getGeneralLedger = useCallback(async (
    accountId: string,
    dateRange?: DateRangeFilter,
    includeAllPages = false,
    page = 1,
  ): Promise<GeneralLedgerAccountReport> => {
    const params = { accountId, startDate: dateRange?.startDate, endDate: dateRange?.endDate, limit: 20, sortOrder: 'desc' } as const;
    const res = await reportsApi.getGeneralLedgerPage({ ...params, page: includeAllPages ? 1 : page });
    const toPage = (result: typeof res, expectedPage: number) => {
      if (!result.meta) {
        if (expectedPage === 1) return { data: result.data, meta: { page: 1, total: result.data.length, pageSize: result.data.length } };
        throw new Error('General Ledger did not return pagination information.');
      }
      return { data: result.data, meta: { page: result.meta.page, total: result.meta.total, pageSize: result.meta.limit } };
    };
    const rawLines = includeAllPages
      ? await collectPages(toPage(res, 1), async (page) => toPage(await reportsApi.getGeneralLedgerPage({ ...params, page }), page), (line) => line.id)
      : res.data;
    const summary = res.summary;
    const transactions = rawLines.map((l) => ({
      journalId: l.journalEntryId || l.id,
      entryNumber: l.entryNumber,
      date: l.transactionDate.slice(0, 10),
      reference: undefined,
      description: l.lineDescription || l.journalDescription || '',
      source: l.sourceType as GeneralLedgerAccountReport['transactions'][number]['source'],
      debit: Number(l.debit ?? 0),
      credit: Number(l.credit ?? 0),
      runningBalance: Number(l.runningBalance ?? 0),
    }));

    const matchedAccount = accounts.find((a) => a.id === accountId);

    if (!summary) {
      const totalDebits = transactions.reduce((s, t) => s + t.debit, 0);
      const totalCredits = transactions.reduce((s, t) => s + t.credit, 0);
      const closingBalance =
        transactions[0]?.runningBalance ?? 0;
      const firstTx = transactions[transactions.length - 1];
      const isCreditNormal =
        matchedAccount?.accountClass === 'LIABILITY' ||
        matchedAccount?.accountClass === 'EQUITY' ||
        matchedAccount?.accountClass === 'INCOME';
      const firstDelta = firstTx
        ? isCreditNormal
          ? firstTx.credit - firstTx.debit
          : firstTx.debit - firstTx.credit
        : 0;
      const openingBalance = firstTx ? firstTx.runningBalance - firstDelta : 0;

      return {
        account: matchedAccount ?? {
          id: accountId,
          code: '',
          name: 'Account',
          classification: 'ASSET',
          accountClass: 'ASSET',
          accountType: 'ASSET',
          accountSubClass: 'CURRENT_ASSET',
          accountSubType: '',
          isSystem: false,
          isActive: true,
          currentBalance: closingBalance,
          currency: 'LKR',
          createdAt: '',
          updatedAt: '',
        },
        dateRange: {
          start: dateRange?.startDate || '',
          end: dateRange?.endDate || '',
        },
        openingBalance,
        closingBalance,
        totalDebits,
        totalCredits,
        transactions,
        pagination: toPage(res, page).meta,
      };
    }

    return {
      account: {
        id: summary.account.id,
        code: summary.account.code,
        name: summary.account.name,
        classification: (summary.account.category?.rootClass || 'ASSET') as Account['accountClass'],
        accountClass: (summary.account.category?.rootClass || 'ASSET') as Account['accountClass'],
        accountType: summary.account.category?.name || 'ASSET',
        accountSubClass: 'CURRENT_ASSET',
        accountSubType: summary.account.category?.name || '',
        isSystem: false,
        isActive: true,
        currentBalance: Number(summary.closingBalance),
        currency: 'LKR',
        createdAt: '',
        updatedAt: '',
      },
      dateRange: {
        start: dateRange?.startDate || '',
        end: dateRange?.endDate || '',
      },
      openingBalance: Number(summary.openingBalance ?? 0),
      closingBalance: Number(summary.closingBalance ?? 0),
      totalDebits: Number(summary.periodTotalDebit ?? 0),
      totalCredits: Number(summary.periodTotalCredit ?? 0),
      transactions,
      pagination: toPage(res, page).meta,
    };
  }, [accounts]);

  const getVatSummary = useCallback(async (dateRange?: DateRangeFilter): Promise<VatReport> => {
    const res = await reportsApi.getVatSummary({
      startDate: dateRange?.startDate,
      endDate: dateRange?.endDate,
    });
    return {
      dateRange: {
        start: res.startDate?.slice(0, 10) || dateRange?.startDate || '',
        end: res.endDate?.slice(0, 10) || dateRange?.endDate || '',
      },
      taxableSales: 0,
      vatCollected: Number(res.outputVat?.netOutputVat ?? 0),
      outputVat: res.outputVat && {
        accountCode: res.outputVat.accountCode,
        credits: Number(res.outputVat.collectedTaxCredit),
        debits: Number(res.outputVat.adjustmentsDebit),
      },
      inputVat: res.inputVat && {
        accountCode: res.inputVat.accountCode,
        debits: Number(res.inputVat.paidTaxDebit),
        credits: Number(res.inputVat.adjustmentsCredit),
      },
      vatPaidOnPurchases: Number(res.inputVat?.netInputVat ?? 0),
      netVatPayable: Number(res.netVatPosition?.netVatPayable ?? 0),
      transactions: [],
    };
  }, []);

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
    getAuditJournals,
    getVatSummary,
  };
}
