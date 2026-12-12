export type DashboardRange = '7d' | '30d' | '90d' | '12m';

export interface KpiDelta {
  value: string;
  isPositive: boolean;
  label?: string;
}

export interface RevenueTrendPoint {
  label: string;
  date: string;
  b2b: number;
  pos: number;
  total: number;
  orders: number;
  b2bOrders?: number;
  posOrders?: number;
  collections?: number;
}

export interface TerritoryShareItem {
  areaId: string;
  areaName: string;
  managerName: string;
  revenue: number;
  target: number;
  sharePct: number;
  collectionRatePct: number;
  activeDealers: number;
}

export interface PaymentMixItem {
  method: string;
  amount: number;
  sharePct: number;
  color: string;
}

export interface StockStageSummary {
  available: number;
  reserved: number;
  dispatch: number;
  delivered: number;
  sold: number;
  damaged: number;
  scrapOff: number;
  totalSkuCount: number;
  totalStockValue?: number;
  damagedStockValue?: number;
  lowStockCount: number;
}

export interface ApprovalQueueItem {
  id: string;
  documentNumber: string;
  module: 'ORDER' | 'PURCHASE_ORDER' | 'CUSTOMER' | 'QUOTATION' | 'COMMISSION' | 'GRN' | 'POS_VARIANCE' | 'PAYMENT';
  counterparty: string;
  amount: number | null;
  waitingSince: string;
  urgency: 'HIGH' | 'MEDIUM' | 'NORMAL';
  route: string;
  statusLabel: string;
}

export interface AuditTrailItem {
  id: string;
  action: string;
  actorName: string;
  actorRole: string;
  entityType: string;
  entityRef: string;
  timestamp: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
}

export interface DirectorDashboardResponse {
  range: DashboardRange;
  generatedAt: string;
  areas: { id: string; name: string }[];
  kpis: {
    totalNetRevenue: { value: number; delta: KpiDelta; b2bValue: number; posValue: number };
    verifiedCollections: { value: number; delta: KpiDelta; collectionRatePct: number };
    openReceivables: { value: number; overdueAmount: number; overdueCount: number };
    pendingExecutiveApprovals: { count: number; breakdown: string };
  };
  revenueTrend: RevenueTrendPoint[];
  territoryBreakdown: TerritoryShareItem[];
  paymentMix: { total: number; items: PaymentMixItem[] };
  inventoryHealth: StockStageSummary;
  orderToCashFunnel: {
    quotationsCount: number;
    ordersCount: number;
    deliveredCount: number;
    invoicedCount: number;
    conversionRatePct: number;
    averageOrderValue: number;
    aovDelta: KpiDelta;
    aovTrend: { label: string; value: number }[];
    openPoCommitment: number;
    openPoCount: number;
  };
  executiveApprovalQueue: ApprovalQueueItem[];
  recentAuditTrail: AuditTrailItem[];
}

export interface ManagerDashboardResponse {
  range: DashboardRange;
  generatedAt: string;
  kpis: {
    netSales: { value: number; delta: KpiDelta; b2bValue: number; posValue: number };
    pendingApprovals: { count: number; urgentCount: number };
    cashInHand: { value: number; unhandedCount: number; overdue24hCount: number };
    fulfillmentRate: { ratePct: number; delta: KpiDelta; awaitingDispatchCount: number };
  };
  salesVsCollectionsTrend: {
    label: string;
    sales: number;
    collections: number;
    orders: number;
  }[];
  approvalsByDepartment: {
    department: string;
    count: number;
    color: string;
    route: string;
  }[];
  showroomPulse: {
    openSessions: number;
    totalTerminals: number;
    todayNetSales: number;
    pendingDayStarts: number;
    pendingCashMovements: number;
    pendingVariances: number;
  };
  warehousePulse: {
    lowStockSkus: number;
    damagedUnits: number;
    pendingGrns: number;
    inTransitDeliveries: number;
  };
  procurementPulse: {
    pendingApprovalCount: number;
    approvedOpenCount: number;
    partiallyReceivedCount: number;
    openCommitmentValue: number;
  };
  priorityApprovalQueue: ApprovalQueueItem[];
  overdueHandovers: {
    repId: string;
    repName: string;
    areaName: string;
    amount: number;
    receiptsCount: number;
    hoursHeld: number;
    isOverdue24h: boolean;
  }[];
}

export interface SalesManagerRepRow {
  repId: string;
  repName: string;
  target: number;
  invoicedSales: number;
  approvedCollections: number;
  achievementPct: number;
}

export interface SalesManagerAreaRow {
  areaId: string;
  areaName: string;
  managerId: string;
  managerName: string;
  target: number;
  invoicedSales: number;
  approvedCollections: number;
  achievementPct: number;
  reps: SalesManagerRepRow[];
}

export interface SalesManagerDashboardResponse {
  range: DashboardRange;
  periodLabel: string;
  generatedAt: string;
  kpis: {
    companyNetSales: { value: number; target: number; attainmentPct: number; delta: KpiDelta };
    approvedCollections: { value: number; efficiencyPct: number; delta: KpiDelta };
    unpaidReceivables: { value: number; overdueAmount: number; overdueInvoices: number };
    salesForceHealth: { activeAreaManagers: number; activeSalesReps: number; pendingApprovals: number };
  };
  monthlyTargetTrend: {
    month: string;
    b2bSales: number;
    posSales: number;
    target: number;
    collections: number;
  }[];
  territoryAttainment: SalesManagerAreaRow[];
  topUnpaidInvoices: {
    id: string;
    invoiceNumber: string;
    customerName: string;
    areaName: string;
    daysOverdue: number;
    balanceAmount: number;
  }[];
  agingBuckets: {
    bucket: string;
    amount: number;
    invoiceCount: number;
    color: string;
  }[];
  collectionsRecoveryTrend: {
    month: string;
    collected: number;
  }[];
  pendingDecisions: {
    orders: ApprovalQueueItem[];
    quotations: ApprovalQueueItem[];
    customers: ApprovalQueueItem[];
    posVariances: ApprovalQueueItem[];
  };
}

export interface SalesRepDashboardResponse {
  generatedAt: string;
  repProfile: {
    id: string;
    name: string;
    areaName: string;
    assignedDealersCount: number;
  };
  kpis: {
    monthlySales: number;
    routeCollections: number;
    walletCashInHand: number;
    pendingHandoverCount: number;
    overdueHandoverCount: number;
    earnedIncentive: number | null;
    incentiveEligible: boolean;
    incentiveSchemeLabel?: string;
    overdueDealersCount: number;
  };
  dueNext7DaysInvoices: {
    id: string;
    invoiceNumber: string;
    orderNumber?: string;
    customerId: string;
    customerName: string;
    customerCode: string;
    contactPerson: string;
    phone: string;
    issueDate: string;
    dueDate: string;
    totalAmount: number;
    balanceAmount: number;
    dueStatus: 'OVERDUE' | 'DUE_TODAY' | 'DUE_TOMORROW' | 'WITHIN_TERMS';
    dueStatusLabel: string;
    overdueDays: number;
  }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    customerName: string;
    status: string;
    statusVariant: 'warning' | 'success' | 'default' | 'destructive';
    totalAmount: number;
    createdAt: string;
    steps: { label: string; state: 'done' | 'current' | 'pending' }[];
  }[];
}

export interface AreaManagerDashboardResponse {
  generatedAt: string;
  areaProfile: {
    areaId: string;
    areaName: string;
    activeRepsCount: number;
    activeDealersCount: number;
  };
  salesPerformance: {
    todaySales: number;
    todayTarget: number | null;
    mtdSales: number;
    mtdTarget: number | null;
  };
  kpis: {
    areaOutstandingAr: number;
    pendingOrderApprovals: number;
    activeFieldOfficers: number;
    overdueDealersCount: number;
  };
  warrantyAlert: {
    unregisteredUnitsCount: number;
    topDealerName: string;
    topDealerPendingCount: number;
  } | null;
  teamLeaderboard: {
    repId: string;
    repName: string;
    periodSales: number;
    approvedCollections: number;
    target: number;
    achievementPct: number;
    ordersCount: number;
    phone: string;
  }[];
  recentAreaOrders: {
    id: string;
    orderNumber: string;
    customerName: string;
    createdByName: string;
    itemsCount: number;
    amount: number;
    status: string;
    createdAtLabel: string;
  }[];
}

export interface PurchasingDashboardResponse {
  role: 'PURCHASING_OFFICER' | 'PURCHASING_MANAGER';
  generatedAt: string;
  kpis: {
    totalProcurementValue: number;
    totalPoCount: number;
    pendingActionCount: number;
    pendingActionLabel: string;
    pendingActionSubtext: string;
    approvedReadyForGrnCount: number;
    partiallyReceivedCount: number;
    activeSuppliersCount: number;
    totalGrnsCount: number;
  };
  recentPurchaseOrders: {
    id: string;
    poNumber: string;
    supplierName: string;
    orderDate: string;
    grandTotal: number;
    currency: string;
    status: string;
    createdByName: string;
  }[];
  actionQueue: {
    id: string;
    poNumber: string;
    supplierName: string;
    grandTotal: number;
    status: string;
    createdByName: string;
    queueBadge: string;
  }[];
  keySuppliers: {
    id: string;
    name: string;
    supplierCode: string;
    paymentTerms: string;
    status: string;
    poCount: number;
  }[];
}

export interface ShowroomManagerDashboardResponse {
  generatedAt: string;
  dailyTokenStatus: {
    hasActiveToken: boolean;
    tokenHint?: string;
    issuedAt?: string;
    expiresAt?: string;
  };
  kpis: {
    openSessionsCount: number;
    totalTerminalsCount: number;
    expectedDrawerCash: number;
    pendingApprovalsCount: number;
    todayNetSales: number;
    todayTransactionsCount: number;
    todayRefundsTotal: number;
  };
  activeAndPendingSessions: {
    id: string;
    sessionNumber: string;
    terminalName: string;
    cashierName: string;
    status: string;
    netSales: number;
    drawerCash: number;
    openedAt: string;
  }[];
  pendingWarrantyReplacements: {
    id: string;
    claimNumber: string;
    customerName: string;
    productName: string;
    replacementProductName: string;
    approvedAt: string;
  }[];
  pendingCashMovements: {
    id: string;
    movementNumber: string;
    type: 'CASH_IN' | 'CASH_OUT';
    amount: number;
    requestedByName: string;
    reason: string;
  }[];
}

export interface InventoryDashboardResponse {
  role: 'STOCK_KEEPER' | 'STOCK_MANAGER';
  generatedAt: string;
  stages: StockStageSummary;
  kpis: {
    activeSkusCount: number;
    availableUnits: number;
    reservedUnits: number;
    // Stock Keeper specific
    draftOrRejectedGrnsCount?: number;
    ordersReadyToDispatchCount?: number;
    inTransitDeliveryNotesCount?: number;
    // Stock Manager specific
    grnsPendingVerificationCount?: number;
    dnRejectionsOrCancellationsCount?: number;
    damagedUnitsCount?: number;
    damagedStockValuation?: number;
  };
  // Stock Keeper queues
  eligibleOrdersToDispatch?: {
    id: string;
    orderNumber: string;
    customerName: string;
    scheduledDeliveryDate: string | null;
    remainingUnits: number;
  }[];
  keeperGrns?: {
    id: string;
    grnNumber: string;
    poNumber: string;
    supplierName: string;
    status: string;
    receivedDate: string;
    itemsCount: number;
  }[];
  lowStockWatch: {
    productId: string;
    sku: string;
    name: string;
    availableQuantity: number;
    reservedQuantity: number;
  }[];
  // Stock Manager queues
  pendingGrnVerifications?: {
    id: string;
    grnNumber: string;
    poNumber: string;
    supplierName: string;
    receivedDate: string;
    totalUnits: number;
    receivedByName: string;
  }[];
  pendingDeliveryDecisions?: {
    id: string;
    dnNumber: string;
    orderNumber: string;
    customerName: string;
    status: string;
    affectedUnits: number;
    submittedAt: string;
  }[];
  damagedStockWatch?: {
    productId: string;
    sku: string;
    name: string;
    damagedQuantity: number;
    estimatedValue: number;
  }[];
}
