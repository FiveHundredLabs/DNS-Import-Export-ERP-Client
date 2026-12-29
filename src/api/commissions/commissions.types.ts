export type CommissionRoleCode =
  | 'SALES_REP'
  | 'AREA_MANAGER'
  | 'SALES_MANAGER'
  | 'SHOWROOM_MANAGER'
  | 'SHOWROOM_CASHIER';

export const COMMISSION_ROLES: CommissionRoleCode[] = [
  'SALES_REP',
  'AREA_MANAGER',
  'SALES_MANAGER',
  'SHOWROOM_MANAGER',
  'SHOWROOM_CASHIER',
];

export const COMMISSION_ROLE_LABELS: Record<CommissionRoleCode, string> = {
  SALES_REP: 'Sales Representative',
  AREA_MANAGER: 'Area Manager',
  SALES_MANAGER: 'Sales Manager',
  SHOWROOM_MANAGER: 'Showroom Manager',
  SHOWROOM_CASHIER: 'Showroom Cashier',
};

export const COMMISSION_ROLE_DESCRIPTIONS: Record<CommissionRoleCode, string> = {
  SALES_REP: 'Field sales representatives visiting assigned dealer accounts and generating orders.',
  AREA_MANAGER: 'Territory managers overseeing regional dealer routes and sales performance.',
  SALES_MANAGER: 'Executive managing sales pipelines, wholesale quotas, and company-wide sales.',
  SHOWROOM_MANAGER: 'Retail showroom outlet manager overseeing store POS sales volume.',
  SHOWROOM_CASHIER: 'Front-desk point-of-sale cashier recording showroom POS sales.',
};

export type CommissionScenarioType = 'COLLECTION_BASED' | 'TIER_BASED' | 'TARGET_BASED';
export type CommissionScopeType = 'INDIVIDUAL' | 'AREA' | 'COMPANY_WIDE' | 'SHOWROOM';
export type TargetScopeType = 'INDIVIDUAL' | 'AREA' | 'COMPANY_WIDE' | 'SHOWROOM' | 'ROLE_DEFAULT';
export type CommissionPeriodStatus = 'OPEN' | 'PENDING_APPROVAL' | 'APPROVED';

export const ROLE_ALLOWED_SCOPES: Record<CommissionRoleCode, CommissionScopeType[]> = {
  SALES_REP: ['INDIVIDUAL'],
  SHOWROOM_CASHIER: ['INDIVIDUAL'],
  AREA_MANAGER: ['INDIVIDUAL', 'AREA'],
  SALES_MANAGER: ['INDIVIDUAL', 'COMPANY_WIDE'],
  SHOWROOM_MANAGER: ['SHOWROOM'],
};

export const ROLE_ALLOWED_SCENARIOS: Record<CommissionRoleCode, CommissionScenarioType[]> = {
  SALES_REP: ['COLLECTION_BASED', 'TIER_BASED', 'TARGET_BASED'],
  AREA_MANAGER: ['COLLECTION_BASED', 'TIER_BASED', 'TARGET_BASED'],
  SALES_MANAGER: ['TIER_BASED', 'TARGET_BASED'],
  SHOWROOM_MANAGER: ['TIER_BASED', 'TARGET_BASED'],
  SHOWROOM_CASHIER: ['TIER_BASED', 'TARGET_BASED'],
};

export interface CommissionPeriodRecord {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  status: CommissionPeriodStatus;
  totalSalesVolume: number;
  totalCollectionsVolume: number;
  totalCommissionAmount: number;
  beneficiariesCount: number;
  submittedById?: string | null;
  submittedAt?: string | null;
  approvedById?: string | null;
  approvedAt?: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: { id: string; fullName: string; displayName: string } | null;
  submittedBy?: { id: string; fullName: string; displayName: string } | null;
  approvedBy?: { id: string; fullName: string; displayName: string } | null;
}

export interface CommissionPeriodSchedule {
  recurringDayOfMonth: number | null;
  isDefault?: boolean;
  updatedAt: string | null;
}

export interface UpdateCommissionPeriodSchedulePayload {
  recurringDayOfMonth: number;
}

export interface UpdateCommissionPeriodScheduleResponse extends CommissionPeriodSchedule {
  currentPeriod: CommissionPeriodRecord;
}

export interface CommissionSchemeTierDto {
  id?: string;
  sortOrder?: number;
  tierLabel: string;
  minSalesAmount: number;
  commissionReward: number;
}

export interface CommissionSchemeRecord {
  id: string;
  roleCode: CommissionRoleCode;
  scopeType: CommissionScopeType;
  targetUserId: string | null;
  targetAreaId: string | null;
  targetUser?: {
    id: string;
    fullName: string;
    displayName: string;
    email: string;
    areaId: string | null;
  } | null;
  targetArea?: { id: string; areaName: string } | null;
  activeScenario: CommissionScenarioType;
  isActive: boolean;
  collectionPercentage: number | null;
  targetSalesAmount: number | null;
  targetCommissionPercentage: number | null;
  applyOnSurplusOnly: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  scheduleStatus: 'ACTIVE' | 'SCHEDULED' | 'EXPIRING';
  tiers: CommissionSchemeTierDto[];
  createdAt: string;
  updatedAt: string;
  createdBy?: { id: string; fullName: string; displayName: string } | null;
  updatedBy?: { id: string; fullName: string; displayName: string } | null;
}

export interface CommissionConfigListResponse {
  nextEffectiveFrom: string;
  items: CommissionSchemeRecord[];
}

export interface UpsertCommissionConfigPayload {
  roleCode: CommissionRoleCode;
  scopeType: CommissionScopeType;
  targetUserId?: string;
  targetAreaId?: string;
  activeScenario: CommissionScenarioType;
  collectionPercentage?: number;
  targetSalesAmount?: number;
  targetCommissionPercentage?: number;
  applyOnSurplusOnly?: boolean;
  tiers?: Array<{
    tierLabel: string;
    minSalesAmount: number;
    commissionReward: number;
  }>;
}

export interface SalesTargetRecord {
  id: string;
  periodId: string;
  scopeType: TargetScopeType;
  roleCode: CommissionRoleCode | null;
  userId: string | null;
  areaId: string | null;
  targetAmount: number;
  notes: string | null;
  user?: { id: string; fullName: string; displayName: string; email: string } | null;
  area?: { id: string; areaName: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalesTargetsListResponse {
  period: CommissionPeriodRecord;
  items: SalesTargetRecord[];
}

export interface UpsertSalesTargetPayload {
  periodId: string;
  scopeType: TargetScopeType;
  roleCode?: CommissionRoleCode;
  userId?: string;
  areaId?: string;
  targetAmount: number;
  notes?: string;
}

export interface CommissionReportRow {
  id?: string;
  userId: string;
  userName: string;
  email: string;
  roleCode: CommissionRoleCode;
  areaId: string | null;
  areaName: string | null;
  scopeType: CommissionScopeType;
  scenarioUsed: CommissionScenarioType;
  effectiveStartDate: string;
  qualifyingSales: number;
  qualifyingCollections: number;
  targetAmount: number;
  targetSource: string;
  commissionEarned: number;
  applicableRateOrTier: string;
  explanation: string;
  achievementPercentage: number;
}

export interface CommissionReportResponse {
  period: CommissionPeriodRecord;
  isSnapshot: boolean;
  summary: {
    totalSalesVolume: number;
    totalCollectionsVolume: number;
    totalCommissionAmount: number;
    beneficiariesCount: number;
    eligibleUsersCount: number;
    topEarner: {
      userName: string;
      roleCode: CommissionRoleCode;
      amount: number;
    } | null;
  };
  items: CommissionReportRow[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PerformanceLedgerItem {
  id: string;
  referenceNumber: string;
  orderNumber?: string;
  orderOwnerName?: string;
  invoiceNumber?: string;
  customerName: string;
  cashierName?: string;
  paymentMethod?: string;
  chequeNumber?: string | null;
  issueDate?: string;
  soldDate?: string;
  collectedDate?: string;
  qualifiedDate?: string | null;
  amount: number;
  paidAmount?: number;
  balanceAmount?: number;
  status: string;
}

export interface MyPerformanceResponse {
  eligible: boolean;
  isSnapshot?: boolean;
  period: CommissionPeriodRecord;
  user: {
    id: string;
    fullName: string;
    roleCode: CommissionRoleCode;
    areaName: string | null;
  };
  message?: string;
  effectiveStartDate?: string;
  scopeType?: CommissionScopeType;
  activeScenario?: CommissionScenarioType;
  scenarioLabel?: string;
  qualifyingSales?: number;
  qualifyingCollections?: number;
  targetAmount?: number;
  targetSource?: string;
  achievementPercentage?: number;
  commissionEarned?: number;
  applicableRateOrTier?: string;
  explanation?: string;
  thresholdProgress?: {
    current: number;
    target: number;
    percentage: number;
  } | null;
  scheme?: CommissionSchemeRecord | null;
  ledger?: {
    ledgerType: 'INVOICES' | 'COLLECTIONS' | 'POS_SALES';
    data: PerformanceLedgerItem[];
    meta: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface TerritoryPerformanceResponse {
  period: CommissionPeriodRecord;
  area: {
    id: string;
    areaName: string;
  };
  territoryTotals: {
    sales: number;
    collections: number;
  };
  manager: {
    eligible: boolean;
    managerId?: string;
    managerName?: string;
    scopeType?: CommissionScopeType;
    activeScenario?: CommissionScenarioType;
    scenarioLabel?: string;
    qualifyingSales?: number;
    qualifyingCollections?: number;
    targetAmount?: number;
    targetSource?: string;
    achievementPercentage?: number;
    commissionEarned?: number;
    applicableRateOrTier?: string;
    explanation?: string;
    scheme?: CommissionSchemeRecord | null;
  };
  subordinateReps: Array<{
    rank: number;
    repId: string;
    repName: string;
    eligible: boolean;
    target: number;
    actualSales: number;
    clearedCollections: number;
    achievementPercentage: number;
    earnedCommission: number;
    scenario: string;
  }>;
}
