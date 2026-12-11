import type {
  AreaManagerDashboardResponse,
  DashboardRange,
  DirectorDashboardResponse,
  InventoryDashboardResponse,
  ManagerDashboardResponse,
  PurchasingDashboardResponse,
  SalesManagerDashboardResponse,
  SalesRepDashboardResponse,
  ShowroomManagerDashboardResponse,
} from '../../../api/dashboards/dashboards.types';

/**
 * PHASE 1 MOCK DATASETS
 * Strictly typed against backend DTO contracts in `src/api/dashboards/dashboards.types.ts`.
 * Will be completely removed in Phase 2+ when replaced by real PostgreSQL `GET /api/v1/dashboards/*` endpoints.
 */

const RANGE_MULTIPLIER: Record<DashboardRange, number> = {
  '7d': 0.26,
  '30d': 1,
  '90d': 2.85,
  '12m': 11.4,
};

function buildDirectorTrend(range: DashboardRange) {
  if (range === '7d') {
    return [
      { label: 'Dec 05', date: '2026-12-05', b2b: 1420000, pos: 540000, total: 1960000, orders: 19 },
      { label: 'Dec 06', date: '2026-12-06', b2b: 1180000, pos: 685000, total: 1865000, orders: 22 },
      { label: 'Dec 07', date: '2026-12-07', b2b: 890000, pos: 720000, total: 1610000, orders: 17 },
      { label: 'Dec 08', date: '2026-12-08', b2b: 1640000, pos: 615000, total: 2255000, orders: 24 },
      { label: 'Dec 09', date: '2026-12-09', b2b: 1820000, pos: 590000, total: 2410000, orders: 26 },
      { label: 'Dec 10', date: '2026-12-10', b2b: 1510000, pos: 745000, total: 2255000, orders: 23 },
      { label: 'Dec 11', date: '2026-12-11', b2b: 1960000, pos: 810000, total: 2770000, orders: 29 },
    ];
  }
  if (range === '90d') {
    return [
      { label: 'Wk 1', date: '2026-09-14', b2b: 6400000, pos: 2800000, total: 9200000, orders: 74 },
      { label: 'Wk 2', date: '2026-09-21', b2b: 7100000, pos: 3050000, total: 10150000, orders: 82 },
      { label: 'Wk 3', date: '2026-09-28', b2b: 6850000, pos: 2940000, total: 9790000, orders: 79 },
      { label: 'Wk 4', date: '2026-10-05', b2b: 7600000, pos: 3280000, total: 10880000, orders: 88 },
      { label: 'Wk 5', date: '2026-10-12', b2b: 8120000, pos: 3420000, total: 11540000, orders: 93 },
      { label: 'Wk 6', date: '2026-10-19', b2b: 7450000, pos: 3190000, total: 10640000, orders: 85 },
      { label: 'Wk 7', date: '2026-10-26', b2b: 8340000, pos: 3610000, total: 11950000, orders: 96 },
      { label: 'Wk 8', date: '2026-11-02', b2b: 8920000, pos: 3780000, total: 12700000, orders: 102 },
      { label: 'Wk 9', date: '2026-11-09', b2b: 8450000, pos: 3560000, total: 12010000, orders: 97 },
      { label: 'Wk 10', date: '2026-11-16', b2b: 9180000, pos: 3890000, total: 13070000, orders: 108 },
      { label: 'Wk 11', date: '2026-11-23', b2b: 8740000, pos: 3710000, total: 12450000, orders: 101 },
      { label: 'Wk 12', date: '2026-11-30', b2b: 9650000, pos: 4120000, total: 13770000, orders: 114 },
    ];
  }
  if (range === '12m') {
    return [
      { label: 'Jan', date: '2026-01-01', b2b: 24500000, pos: 11200000, total: 35700000, orders: 280 },
      { label: 'Feb', date: '2026-02-01', b2b: 26100000, pos: 11800000, total: 37900000, orders: 295 },
      { label: 'Mar', date: '2026-03-01', b2b: 28900000, pos: 12900000, total: 41800000, orders: 326 },
      { label: 'Apr', date: '2026-04-01', b2b: 27400000, pos: 13400000, total: 40800000, orders: 318 },
      { label: 'May', date: '2026-05-01', b2b: 30200000, pos: 13100000, total: 43300000, orders: 339 },
      { label: 'Jun', date: '2026-06-01', b2b: 31800000, pos: 14200000, total: 46000000, orders: 352 },
      { label: 'Jul', date: '2026-07-01', b2b: 29600000, pos: 13900000, total: 43500000, orders: 341 },
      { label: 'Aug', date: '2026-08-01', b2b: 33400000, pos: 14800000, total: 48200000, orders: 374 },
      { label: 'Sep', date: '2026-09-01', b2b: 34900000, pos: 15200000, total: 50100000, orders: 389 },
      { label: 'Oct', date: '2026-10-01', b2b: 36200000, pos: 15900000, total: 52100000, orders: 405 },
      { label: 'Nov', date: '2026-11-01', b2b: 37800000, pos: 16400000, total: 54200000, orders: 419 },
      { label: 'Dec', date: '2026-12-01', b2b: 39400000, pos: 17100000, total: 56500000, orders: 438 },
    ];
  }
  // 30d default (15 bi-daily points for crisp visual bars)
  return [
    { label: 'Nov 13', date: '2026-11-13', b2b: 1840000, pos: 820000, total: 2660000, orders: 22 },
    { label: 'Nov 15', date: '2026-11-15', b2b: 2150000, pos: 940000, total: 3090000, orders: 25 },
    { label: 'Nov 17', date: '2026-11-17', b2b: 1690000, pos: 780000, total: 2470000, orders: 20 },
    { label: 'Nov 19', date: '2026-11-19', b2b: 2480000, pos: 1090000, total: 3570000, orders: 31 },
    { label: 'Nov 21', date: '2026-11-21', b2b: 2210000, pos: 1120000, total: 3330000, orders: 28 },
    { label: 'Nov 23', date: '2026-11-23', b2b: 1740000, pos: 890000, total: 2630000, orders: 21 },
    { label: 'Nov 25', date: '2026-11-25', b2b: 2690000, pos: 1210000, total: 3900000, orders: 34 },
    { label: 'Nov 27', date: '2026-11-27', b2b: 2320000, pos: 1040000, total: 3360000, orders: 29 },
    { label: 'Nov 29', date: '2026-11-29', b2b: 1980000, pos: 960000, total: 2940000, orders: 24 },
    { label: 'Dec 01', date: '2026-12-01', b2b: 2840000, pos: 1280000, total: 4120000, orders: 36 },
    { label: 'Dec 03', date: '2026-12-03', b2b: 2510000, pos: 1150000, total: 3660000, orders: 31 },
    { label: 'Dec 05', date: '2026-12-05', b2b: 2190000, pos: 1020000, total: 3210000, orders: 27 },
    { label: 'Dec 07', date: '2026-12-07', b2b: 2950000, pos: 1340000, total: 4290000, orders: 38 },
    { label: 'Dec 09', date: '2026-12-09', b2b: 2760000, pos: 1290000, total: 4050000, orders: 35 },
    { label: 'Dec 11', date: '2026-12-11', b2b: 3120000, pos: 1410000, total: 4530000, orders: 41 },
  ];
}

export function getMockDirectorDashboard(
  range: DashboardRange = '30d',
  areaId: string = 'ALL',
): DirectorDashboardResponse {
  const m = RANGE_MULTIPLIER[range];
  const areaScale = areaId === 'ALL' ? 1 : areaId === 'area-colombo' ? 0.36 : areaId === 'area-gampaha' ? 0.28 : areaId === 'area-kandy' ? 0.21 : 0.15;
  const b2b = Math.round(33470000 * m * areaScale);
  const pos = Math.round(16340000 * m * (areaId === 'ALL' ? 1 : 0));
  const totalRev = b2b + pos;
  const verifiedColl = Math.round(totalRev * 0.842);

  return {
    range,
    generatedAt: new Date().toISOString(),
    areas: [
      { id: 'area-colombo', name: 'Colombo Metro' },
      { id: 'area-gampaha', name: 'Gampaha & Kelaniya' },
      { id: 'area-kandy', name: 'Central (Kandy)' },
      { id: 'area-southern', name: 'Southern Belt' },
    ],
    kpis: {
      totalNetRevenue: {
        value: totalRev,
        delta: { value: '+16.4%', isPositive: true, label: 'vs prev period' },
        b2bValue: b2b,
        posValue: pos,
      },
      verifiedCollections: {
        value: verifiedColl,
        delta: { value: '+11.8%', isPositive: true, label: 'cleared & approved' },
        collectionRatePct: 84.2,
      },
      openReceivables: {
        value: Math.round(14850000 * areaScale),
        overdueAmount: Math.round(3920000 * areaScale),
        overdueCount: Math.max(2, Math.round(14 * areaScale)),
      },
      pendingExecutiveApprovals: {
        count: 7,
        breakdown: '3 Orders · 2 POs · 1 Customer · 1 Commission',
      },
    },
    revenueTrend: buildDirectorTrend(range).map((pt) => ({
      ...pt,
      b2b: Math.round(pt.b2b * areaScale),
      pos: areaId === 'ALL' ? pt.pos : 0,
      total: Math.round(pt.b2b * areaScale) + (areaId === 'ALL' ? pt.pos : 0),
      orders: Math.max(1, Math.round(pt.orders * areaScale)),
    })),
    territoryBreakdown: [
      {
        areaId: 'area-colombo',
        areaName: 'Colombo Metro',
        managerName: 'Chandu Perera',
        revenue: Math.round(12050000 * m),
        target: Math.round(11500000 * m),
        sharePct: 36,
        collectionRatePct: 88.4,
        activeDealers: 42,
      },
      {
        areaId: 'area-gampaha',
        areaName: 'Gampaha & Kelaniya',
        managerName: 'Tharindu Silva',
        revenue: Math.round(9370000 * m),
        target: Math.round(10000000 * m),
        sharePct: 28,
        collectionRatePct: 82.1,
        activeDealers: 31,
      },
      {
        areaId: 'area-kandy',
        areaName: 'Central (Kandy)',
        managerName: 'Dinesh Bandara',
        revenue: Math.round(7030000 * m),
        target: Math.round(7200000 * m),
        sharePct: 21,
        collectionRatePct: 79.5,
        activeDealers: 24,
      },
      {
        areaId: 'area-southern',
        areaName: 'Southern Belt',
        managerName: 'Nimal Fernando',
        revenue: Math.round(5020000 * m),
        target: Math.round(5500000 * m),
        sharePct: 15,
        collectionRatePct: 85.0,
        activeDealers: 19,
      },
    ],
    paymentMix: {
      total: verifiedColl,
      items: [
        { method: 'Bank Transfer', amount: Math.round(verifiedColl * 0.37), sharePct: 37, color: '#263183' },
        { method: 'Cleared Cheques', amount: Math.round(verifiedColl * 0.31), sharePct: 31, color: '#0D9488' },
        { method: 'Field & POS Cash', amount: Math.round(verifiedColl * 0.22), sharePct: 22, color: '#D97706' },
        { method: 'Showroom Card', amount: Math.round(verifiedColl * 0.1), sharePct: 10, color: '#7C3AED' },
      ],
    },
    inventoryHealth: {
      available: 4820,
      reserved: 645,
      dispatch: 218,
      delivered: 312,
      sold: 14280,
      damaged: 47,
      scrapOff: 19,
      totalSkuCount: 164,
      totalStockValue: 68420000,
      damagedStockValue: 742000,
      lowStockCount: 11,
    },
    orderToCashFunnel: {
      quotationsCount: Math.round(196 * m),
      ordersCount: Math.round(148 * m),
      deliveredCount: Math.round(136 * m),
      invoicedCount: Math.round(132 * m),
      conversionRatePct: 75.5,
      averageOrderValue: 248500,
      aovDelta: { value: '+8.3%', isPositive: true },
      aovTrend: [
        { label: 'Jul', value: 198 },
        { label: 'Aug', value: 212 },
        { label: 'Sep', value: 205 },
        { label: 'Oct', value: 226 },
        { label: 'Nov', value: 239 },
        { label: 'Dec', value: 249 },
      ],
      openPoCommitment: 18650000,
      openPoCount: 9,
    },
    executiveApprovalQueue: [
      {
        id: 'ord-901',
        documentNumber: 'SO-2026-0418',
        module: 'ORDER',
        counterparty: 'Lanka Industrial Engineering',
        amount: 2480000,
        waitingSince: '2h ago',
        urgency: 'HIGH',
        route: '/approvals/my-approvals',
        statusLabel: 'Special Discount > 12%',
      },
      {
        id: 'po-311',
        documentNumber: 'PO-2026-0194',
        module: 'PURCHASE_ORDER',
        counterparty: 'Shenzhen PowerTools Co.',
        amount: 6450000,
        waitingSince: '4h ago',
        urgency: 'HIGH',
        route: '/approvals/my-approvals',
        statusLabel: 'Final Director Sign-Off',
      },
      {
        id: 'cust-77',
        documentNumber: 'CUS-2026-089',
        module: 'CUSTOMER',
        counterparty: 'Apex Hardware & Electricals',
        amount: 1500000,
        waitingSince: '6h ago',
        urgency: 'MEDIUM',
        route: '/approvals/my-approvals',
        statusLabel: 'Credit Limit > Default',
      },
      {
        id: 'com-12',
        documentNumber: 'COM-2026-NOV',
        module: 'COMMISSION',
        counterparty: 'Nov 2026 Period Run (18 Staff)',
        amount: 1185000,
        waitingSince: '1d ago',
        urgency: 'MEDIUM',
        route: '/commissions',
        statusLabel: 'Awaiting Approval',
      },
      {
        id: 'ord-897',
        documentNumber: 'SO-2026-0412',
        module: 'ORDER',
        counterparty: 'Ceylon Metro Contractors',
        amount: 1790000,
        waitingSince: '1d ago',
        urgency: 'NORMAL',
        route: '/approvals/my-approvals',
        statusLabel: 'Credit Days Override (45d)',
      },
    ],
    recentAuditTrail: [
      {
        id: 'aud-1',
        action: 'ORDER_APPROVED',
        actorName: 'Ramesh Wickrama',
        actorRole: 'MANAGER',
        entityType: 'Order',
        entityRef: 'SO-2026-0415',
        timestamp: '12 mins ago',
        severity: 'INFO',
      },
      {
        id: 'aud-2',
        action: 'CREDIT_TERMS_UPDATED',
        actorName: 'Director Admin',
        actorRole: 'DIRECTOR',
        entityType: 'CreditTermsConfig',
        entityRef: 'Default 30d / 500k',
        timestamp: '48 mins ago',
        severity: 'WARNING',
      },
      {
        id: 'aud-3',
        action: 'STOCK_DAMAGED_RECOVERED',
        actorName: 'Bandara Lead',
        actorRole: 'STOCK_MANAGER',
        entityType: 'StockBalance',
        entityRef: 'SKU-DRL-800W (+4 units)',
        timestamp: '2h ago',
        severity: 'INFO',
      },
      {
        id: 'aud-4',
        action: 'POS_VARIANCE_ESCALATED',
        actorName: 'Nadeesha K.',
        actorRole: 'SHOWROOM_MANAGER',
        entityType: 'PosSession',
        entityRef: 'POS-20261210-02 (-LKR 1,500)',
        timestamp: '4h ago',
        severity: 'CRITICAL',
      },
      {
        id: 'aud-5',
        action: 'PO_VERIFIED',
        actorName: 'Saman Kumara',
        actorRole: 'PURCHASING_MANAGER',
        entityType: 'PurchaseOrder',
        entityRef: 'PO-2026-0194',
        timestamp: '5h ago',
        severity: 'INFO',
      },
    ],
  };
}

export function getMockManagerDashboard(range: DashboardRange = '30d'): ManagerDashboardResponse {
  const m = RANGE_MULTIPLIER[range];
  const b2b = Math.round(33470000 * m);
  const pos = Math.round(16340000 * m);

  return {
    range,
    generatedAt: new Date().toISOString(),
    kpis: {
      netSales: {
        value: b2b + pos,
        delta: { value: '+14.1%', isPositive: true, label: 'vs prev period' },
        b2bValue: b2b,
        posValue: pos,
      },
      pendingApprovals: {
        count: 13,
        urgentCount: 4,
      },
      cashInHand: {
        value: 1485000,
        unhandedCount: 9,
        overdue24hCount: 3,
      },
      fulfillmentRate: {
        ratePct: 92.4,
        delta: { value: '+3.1%', isPositive: true },
        awaitingDispatchCount: 8,
      },
    },
    salesVsCollectionsTrend: [
      { label: 'Nov 15', sales: 3090000, collections: 2680000, orders: 25 },
      { label: 'Nov 19', sales: 3570000, collections: 3120000, orders: 31 },
      { label: 'Nov 23', sales: 2630000, collections: 2890000, orders: 21 },
      { label: 'Nov 27', sales: 3360000, collections: 2940000, orders: 29 },
      { label: 'Dec 01', sales: 4120000, collections: 3510000, orders: 36 },
      { label: 'Dec 05', sales: 3210000, collections: 3390000, orders: 27 },
      { label: 'Dec 09', sales: 4050000, collections: 3680000, orders: 35 },
      { label: 'Dec 11', sales: 4530000, collections: 3920000, orders: 41 },
    ],
    approvalsByDepartment: [
      { department: 'Sales Orders', count: 4, color: '#263183', route: '/approvals/my-approvals' },
      { department: 'Purchase Orders', count: 3, color: '#0D9488', route: '/approvals/my-approvals' },
      { department: 'Customer Credit', count: 2, color: '#D97706', route: '/approvals/my-approvals' },
      { department: 'Payment Receipts', count: 2, color: '#059669', route: '/payments' },
      { department: 'POS Variances', count: 2, color: '#E11D48', route: '/pos' },
    ],
    showroomPulse: {
      openSessions: 2,
      totalTerminals: 2,
      todayNetSales: 784500,
      pendingDayStarts: 0,
      pendingCashMovements: 1,
      pendingVariances: 1,
    },
    warehousePulse: {
      lowStockSkus: 11,
      damagedUnits: 47,
      pendingGrns: 3,
      inTransitDeliveries: 6,
    },
    procurementPulse: {
      pendingApprovalCount: 3,
      approvedOpenCount: 6,
      partiallyReceivedCount: 3,
      openCommitmentValue: 18650000,
    },
    priorityApprovalQueue: [
      {
        id: 'm-1',
        documentNumber: 'SO-2026-0419',
        module: 'ORDER',
        counterparty: 'Muthurajawela Engineering',
        amount: 1245000,
        waitingSince: '45m ago',
        urgency: 'HIGH',
        route: '/approvals/my-approvals',
        statusLabel: 'Pending Manager Approval',
      },
      {
        id: 'm-2',
        documentNumber: 'POS-20261210-02',
        module: 'POS_VARIANCE',
        counterparty: 'Main Counter — Cashier Dilshan',
        amount: -1500,
        waitingSince: '3h ago',
        urgency: 'HIGH',
        route: '/pos',
        statusLabel: 'Cash Shortage Variance',
      },
      {
        id: 'm-3',
        documentNumber: 'PO-2026-0196',
        module: 'PURCHASE_ORDER',
        counterparty: 'Asia Industrial Imports',
        amount: 3820000,
        waitingSince: '5h ago',
        urgency: 'MEDIUM',
        route: '/approvals/my-approvals',
        statusLabel: 'Verified by Purchasing Mgr',
      },
      {
        id: 'm-4',
        documentNumber: 'CUS-2026-091',
        module: 'CUSTOMER',
        counterparty: 'Gampaha Mega Hardware',
        amount: 950000,
        waitingSince: '8h ago',
        urgency: 'MEDIUM',
        route: '/approvals/my-approvals',
        statusLabel: 'Credit Onboarding Review',
      },
      {
        id: 'm-5',
        documentNumber: 'GRN-2026-0088',
        module: 'GRN',
        counterparty: 'Nippon Bearings Lanka',
        amount: 2140000,
        waitingSince: '1d ago',
        urgency: 'NORMAL',
        route: '/approvals/my-approvals',
        statusLabel: 'Verified by Stock Mgr',
      },
    ],
    overdueHandovers: [
      {
        repId: 'rep-1',
        repName: 'Yesandu Rathnayake',
        areaName: 'Colombo Metro',
        amount: 465000,
        receiptsCount: 3,
        hoursHeld: 31,
        isOverdue24h: true,
      },
      {
        repId: 'rep-2',
        repName: 'Kasun Wijesinghe',
        areaName: 'Gampaha & Kelaniya',
        amount: 380000,
        receiptsCount: 2,
        hoursHeld: 27,
        isOverdue24h: true,
      },
      {
        repId: 'rep-3',
        repName: 'Ruwan Silva',
        areaName: 'Central (Kandy)',
        amount: 295000,
        receiptsCount: 2,
        hoursHeld: 25,
        isOverdue24h: true,
      },
      {
        repId: 'rep-4',
        repName: 'Sahan Perera',
        areaName: 'Southern Belt',
        amount: 345000,
        receiptsCount: 2,
        hoursHeld: 11,
        isOverdue24h: false,
      },
    ],
  };
}

export function getMockSalesManagerDashboard(
  range: DashboardRange = '30d',
): SalesManagerDashboardResponse {
  const m = RANGE_MULTIPLIER[range];
  const achieved = Math.round(49810000 * m);
  const target = Math.round(46000000 * m);

  return {
    range,
    periodLabel: range === '30d' ? 'Dec 2026 Active Period' : range === '90d' ? 'Q4 2026 Rolling' : range === '12m' ? 'FY 2026 Full Year' : 'Last 7 Days',
    generatedAt: new Date().toISOString(),
    kpis: {
      companyNetSales: {
        value: achieved,
        target,
        attainmentPct: Number(((achieved / target) * 100).toFixed(1)),
        delta: { value: '+15.8%', isPositive: true, label: 'vs prev period' },
      },
      approvedCollections: {
        value: Math.round(achieved * 0.836),
        efficiencyPct: 83.6,
        delta: { value: '+9.4%', isPositive: true, label: 'cleared + approved' },
      },
      unpaidReceivables: {
        value: 14850000,
        overdueAmount: 3920000,
        overdueInvoices: 14,
      },
      salesForceHealth: {
        activeAreaManagers: 4,
        activeSalesReps: 16,
        pendingApprovals: 6,
      },
    },
    monthlyTargetTrend: [
      { month: 'Jul', b2bSales: 29600000, posSales: 13900000, target: 42000000, collections: 36400000 },
      { month: 'Aug', b2bSales: 33400000, posSales: 14800000, target: 45000000, collections: 40100000 },
      { month: 'Sep', b2bSales: 34900000, posSales: 15200000, target: 47000000, collections: 42300000 },
      { month: 'Oct', b2bSales: 36200000, posSales: 15900000, target: 48000000, collections: 44600000 },
      { month: 'Nov', b2bSales: 37800000, posSales: 16400000, target: 50000000, collections: 46200000 },
      { month: 'Dec', b2bSales: 39400000, posSales: 17100000, target: 52000000, collections: 48900000 },
    ],
    territoryAttainment: [
      {
        areaId: 'area-colombo',
        areaName: 'Colombo Metro',
        managerId: 'am-1',
        managerName: 'Chandu Perera',
        target: 11500000,
        invoicedSales: 12050000,
        approvedCollections: 10650000,
        achievementPct: 104.8,
        reps: [
          { repId: 'sr-1', repName: 'Yesandu Rathnayake', target: 4000000, invoicedSales: 4420000, approvedCollections: 3980000, achievementPct: 110.5 },
          { repId: 'sr-2', repName: 'Kavindu Jayasuriya', target: 3500000, invoicedSales: 3690000, approvedCollections: 3250000, achievementPct: 105.4 },
          { repId: 'sr-3', repName: 'Nipun Fernando', target: 4000000, invoicedSales: 3940000, approvedCollections: 3420000, achievementPct: 98.5 },
        ],
      },
      {
        areaId: 'area-gampaha',
        areaName: 'Gampaha & Kelaniya',
        managerId: 'am-2',
        managerName: 'Tharindu Silva',
        target: 10000000,
        invoicedSales: 9370000,
        approvedCollections: 7690000,
        achievementPct: 93.7,
        reps: [
          { repId: 'sr-4', repName: 'Kasun Wijesinghe', target: 3500000, invoicedSales: 3480000, approvedCollections: 2940000, achievementPct: 99.4 },
          { repId: 'sr-5', repName: 'Nuwan Jayasinghe', target: 3500000, invoicedSales: 3120000, approvedCollections: 2560000, achievementPct: 89.1 },
          { repId: 'sr-6', repName: 'Harsha Lakmal', target: 3000000, invoicedSales: 2770000, approvedCollections: 2190000, achievementPct: 92.3 },
        ],
      },
      {
        areaId: 'area-kandy',
        areaName: 'Central (Kandy)',
        managerId: 'am-3',
        managerName: 'Dinesh Bandara',
        target: 7200000,
        invoicedSales: 7030000,
        approvedCollections: 5590000,
        achievementPct: 97.6,
        reps: [
          { repId: 'sr-7', repName: 'Ruwan Silva', target: 3600000, invoicedSales: 3710000, approvedCollections: 3010000, achievementPct: 103.1 },
          { repId: 'sr-8', repName: 'Malith Senanayake', target: 3600000, invoicedSales: 3320000, approvedCollections: 2580000, achievementPct: 92.2 },
        ],
      },
      {
        areaId: 'area-southern',
        areaName: 'Southern Belt',
        managerId: 'am-4',
        managerName: 'Nimal Fernando',
        target: 5500000,
        invoicedSales: 5020000,
        approvedCollections: 4270000,
        achievementPct: 91.3,
        reps: [
          { repId: 'sr-9', repName: 'Sahan Perera', target: 2800000, invoicedSales: 2680000, approvedCollections: 2340000, achievementPct: 95.7 },
          { repId: 'sr-10', repName: 'Asela Madushan', target: 2700000, invoicedSales: 2340000, approvedCollections: 1930000, achievementPct: 86.7 },
        ],
      },
    ],
    topUnpaidInvoices: [
      { id: 'inv-1', invoiceNumber: 'INV-2026-0812', customerName: 'Alpha Industrial Supplies', areaName: 'Colombo Metro', daysOverdue: 48, balanceAmount: 1450000 },
      { id: 'inv-2', invoiceNumber: 'INV-2026-0849', customerName: 'Muthurajawela Eng.', areaName: 'Gampaha & Kelaniya', daysOverdue: 34, balanceAmount: 1120000 },
      { id: 'inv-3', invoiceNumber: 'INV-2026-0891', customerName: 'Kandy Mega Electricals', areaName: 'Central (Kandy)', daysOverdue: 26, balanceAmount: 840000 },
      { id: 'inv-4', invoiceNumber: 'INV-2026-0914', customerName: 'Southern Builders Depot', areaName: 'Southern Belt', daysOverdue: 15, balanceAmount: 620000 },
      { id: 'inv-5', invoiceNumber: 'INV-2026-0942', customerName: 'Metro Hardware Hub', areaName: 'Colombo Metro', daysOverdue: 6, balanceAmount: 485000 },
    ],
    agingBuckets: [
      { bucket: 'Current', amount: 6420000, invoiceCount: 28, color: '#059669' },
      { bucket: '1–30d', amount: 4510000, invoiceCount: 16, color: '#0D9488' },
      { bucket: '31–60d', amount: 2340000, invoiceCount: 8, color: '#D97706' },
      { bucket: '61–90d', amount: 1090000, invoiceCount: 4, color: '#EA580C' },
      { bucket: '90d+', amount: 490000, invoiceCount: 2, color: '#E11D48' },
    ],
    collectionsRecoveryTrend: [
      { month: 'Jul', collected: 36400000 },
      { month: 'Aug', collected: 40100000 },
      { month: 'Sep', collected: 42300000 },
      { month: 'Oct', collected: 44600000 },
      { month: 'Nov', collected: 46200000 },
      { month: 'Dec', collected: 48900000 },
    ],
    pendingDecisions: {
      orders: [
        { id: 'so-1', documentNumber: 'SO-2026-0421', module: 'ORDER', counterparty: 'Lanka Electrical Superstore', amount: 890000, waitingSince: '1h ago', urgency: 'HIGH', route: '/approvals/my-approvals', statusLabel: 'Area Verified · Awaiting SM' },
        { id: 'so-2', documentNumber: 'SO-2026-0420', module: 'ORDER', counterparty: 'Kottawa Hardware Center', amount: 540000, waitingSince: '3h ago', urgency: 'MEDIUM', route: '/approvals/my-approvals', statusLabel: 'Standard Approval' },
      ],
      quotations: [
        { id: 'qt-1', documentNumber: 'QT-2026-0218', module: 'QUOTATION', counterparty: 'Ceylon Power Works', amount: 1320000, waitingSince: '2h ago', urgency: 'HIGH', route: '/quotations', statusLabel: 'Discount Exception 8.5%' },
      ],
      customers: [
        { id: 'cu-1', documentNumber: 'CUS-2026-094', module: 'CUSTOMER', counterparty: 'Ruhunu Tools & Machinery', amount: 450000, waitingSince: '5h ago', urgency: 'NORMAL', route: '/customers/onboarding', statusLabel: 'Within Default Credit Terms' },
      ],
      posVariances: [
        { id: 'pv-1', documentNumber: 'POS-20261210-02', module: 'POS_VARIANCE', counterparty: 'Showroom Counter 1 — Dilshan', amount: -1500, waitingSince: '3h ago', urgency: 'HIGH', route: '/pos', statusLabel: 'Cash Shortage Variance' },
      ],
    },
  };
}

export function getMockSalesRepDashboard(userName = 'Yesandu Rathnayake', areaName = 'Colombo Metro'): SalesRepDashboardResponse {
  return {
    generatedAt: new Date().toISOString(),
    repProfile: {
      id: 'mock-rep-1',
      name: userName,
      areaName,
      assignedDealersCount: 18,
    },
    kpis: {
      monthlySales: 4420000,
      routeCollections: 3980000,
      walletCashInHand: 185000,
      pendingHandoverCount: 3,
      overdueHandoverCount: 1,
      earnedIncentive: 139300,
      incentiveEligible: true,
      incentiveSchemeLabel: '3.5% Collection Scheme',
      overdueDealersCount: 2,
    },
    dueNext7DaysInvoices: [
      {
        id: 'inv-sr-1',
        invoiceNumber: 'INV-2026-0918',
        orderNumber: 'SO-2026-0388',
        customerId: 'cust-1',
        customerName: 'Alpha Industrial Supplies',
        customerCode: 'CUS-0042',
        contactPerson: 'Suresh Bandara',
        phone: '+94771234567',
        issueDate: '2026-11-02',
        dueDate: '2026-12-02',
        totalAmount: 680000,
        balanceAmount: 420000,
        dueStatus: 'OVERDUE',
        dueStatusLabel: 'Overdue by 9d',
        overdueDays: 9,
      },
      {
        id: 'inv-sr-2',
        invoiceNumber: 'INV-2026-0944',
        orderNumber: 'SO-2026-0401',
        customerId: 'cust-2',
        customerName: 'Lanka Electrical Superstore',
        customerCode: 'CUS-0019',
        contactPerson: 'Pradeep Kumara',
        phone: '+94772345678',
        issueDate: '2026-11-11',
        dueDate: '2026-12-11',
        totalAmount: 345000,
        balanceAmount: 345000,
        dueStatus: 'DUE_TODAY',
        dueStatusLabel: 'Due Today',
        overdueDays: 0,
      },
      {
        id: 'inv-sr-3',
        invoiceNumber: 'INV-2026-0952',
        orderNumber: 'SO-2026-0407',
        customerId: 'cust-3',
        customerName: 'Maharagama Builders Mart',
        customerCode: 'CUS-0061',
        contactPerson: 'Anura Perera',
        phone: '+94773456789',
        issueDate: '2026-11-12',
        dueDate: '2026-12-12',
        totalAmount: 215000,
        balanceAmount: 215000,
        dueStatus: 'DUE_TOMORROW',
        dueStatusLabel: 'Due Tomorrow',
        overdueDays: 0,
      },
      {
        id: 'inv-sr-4',
        invoiceNumber: 'INV-2026-0960',
        orderNumber: 'SO-2026-0411',
        customerId: 'cust-4',
        customerName: 'Kottawa Power Tools',
        customerCode: 'CUS-0083',
        contactPerson: 'Chamara Silva',
        phone: '+94774567890',
        issueDate: '2026-11-16',
        dueDate: '2026-12-16',
        totalAmount: 190000,
        balanceAmount: 190000,
        dueStatus: 'WITHIN_TERMS',
        dueStatusLabel: 'Due in 5d',
        overdueDays: 0,
      },
    ],
    recentOrders: [
      {
        id: 'ord-sr-1',
        orderNumber: 'SO-2026-0421',
        customerName: 'Lanka Electrical Superstore',
        status: 'Pending Approval',
        statusVariant: 'warning',
        totalAmount: 890000,
        createdAt: 'Today, 10:15 AM',
        steps: [
          { label: 'Order Submitted', state: 'done' },
          { label: 'Sales Manager Review', state: 'current' },
          { label: 'Warehouse Dispatch', state: 'pending' },
        ],
      },
      {
        id: 'ord-sr-2',
        orderNumber: 'SO-2026-0416',
        customerName: 'Maharagama Builders Mart',
        status: 'Dispatched',
        statusVariant: 'success',
        totalAmount: 465000,
        createdAt: 'Yesterday',
        steps: [
          { label: 'Order Approved', state: 'done' },
          { label: 'Delivery Note DN-0318', state: 'done' },
          { label: 'En Route for Delivery', state: 'current' },
        ],
      },
      {
        id: 'ord-sr-3',
        orderNumber: 'SO-2026-0409',
        customerName: 'Kottawa Power Tools',
        status: 'Delivered',
        statusVariant: 'success',
        totalAmount: 312000,
        createdAt: 'Dec 09',
        steps: [
          { label: 'Order Approved', state: 'done' },
          { label: 'Delivered & Signed', state: 'done' },
          { label: 'Invoiced (INV-0960)', state: 'done' },
        ],
      },
    ],
  };
}

export function getMockAreaManagerDashboard(areaName = 'Colombo Metro'): AreaManagerDashboardResponse {
  return {
    generatedAt: new Date().toISOString(),
    areaProfile: {
      areaId: 'area-colombo',
      areaName,
      activeRepsCount: 4,
      activeDealersCount: 42,
    },
    salesPerformance: {
      todaySales: 685000,
      todayTarget: 750000,
      mtdSales: 12050000,
      mtdTarget: 11500000,
    },
    kpis: {
      areaOutstandingAr: 4180000,
      pendingOrderApprovals: 3,
      activeFieldOfficers: 4,
      overdueDealersCount: 4,
    },
    warrantyAlert: {
      unregisteredUnitsCount: 14,
      topDealerName: 'Alpha Industrial Supplies',
      topDealerPendingCount: 6,
    },
    teamLeaderboard: [
      {
        repId: 'sr-1',
        repName: 'Yesandu Rathnayake',
        periodSales: 4420000,
        approvedCollections: 3980000,
        target: 4000000,
        achievementPct: 110.5,
        ordersCount: 19,
        phone: '+94771234567',
      },
      {
        repId: 'sr-2',
        repName: 'Kavindu Jayasuriya',
        periodSales: 3690000,
        approvedCollections: 3250000,
        target: 3500000,
        achievementPct: 105.4,
        ordersCount: 15,
        phone: '+94772345678',
      },
      {
        repId: 'sr-3',
        repName: 'Nipun Fernando',
        periodSales: 2540000,
        approvedCollections: 2180000,
        target: 2800000,
        achievementPct: 90.7,
        ordersCount: 12,
        phone: '+94773456789',
      },
      {
        repId: 'sr-4',
        repName: 'Thilina Gunawardena',
        periodSales: 1400000,
        approvedCollections: 1240000,
        target: 1800000,
        achievementPct: 77.8,
        ordersCount: 8,
        phone: '+94774567890',
      },
    ],
    recentAreaOrders: [
      {
        id: 'ao-1',
        orderNumber: 'SO-2026-0422',
        customerName: 'Colombo Hardware & Tools',
        createdByName: 'Yesandu Rathnayake',
        itemsCount: 5,
        amount: 425000,
        status: 'PENDING_APPROVAL',
        createdAtLabel: 'Today, 11:10 AM',
      },
      {
        id: 'ao-2',
        orderNumber: 'SO-2026-0419',
        customerName: 'Nugegoda Industrial Mart',
        createdByName: 'Kavindu Jayasuriya',
        itemsCount: 3,
        amount: 285000,
        status: 'APPROVED',
        createdAtLabel: 'Today, 09:45 AM',
      },
      {
        id: 'ao-3',
        orderNumber: 'SO-2026-0416',
        customerName: 'Maharagama Builders Mart',
        createdByName: 'Nipun Fernando',
        itemsCount: 7,
        amount: 640000,
        status: 'DISPATCHED',
        createdAtLabel: 'Yesterday',
      },
    ],
  };
}

export function getMockPurchasingDashboard(
  role: 'PURCHASING_OFFICER' | 'PURCHASING_MANAGER',
): PurchasingDashboardResponse {
  const isManager = role === 'PURCHASING_MANAGER';
  return {
    role,
    generatedAt: new Date().toISOString(),
    kpis: {
      totalProcurementValue: 28450000,
      totalPoCount: 24,
      pendingActionCount: isManager ? 4 : 5,
      pendingActionLabel: isManager ? 'Awaiting My Verification' : 'My Drafts & Submitted',
      pendingActionSubtext: isManager
        ? 'POs submitted by officers awaiting verification'
        : '2 Drafts · 2 Verification · 1 Manager Approval',
      approvedReadyForGrnCount: 9,
      partiallyReceivedCount: 3,
      activeSuppliersCount: 18,
      totalGrnsCount: 31,
    },
    recentPurchaseOrders: [
      { id: 'po-1', poNumber: 'PO-2026-0198', supplierName: 'Shenzhen PowerTools Co.', orderDate: '2026-12-10', grandTotal: 4250000, currency: 'LKR', status: 'PENDING_VERIFICATION', createdByName: 'Amila Jayawardena' },
      { id: 'po-2', poNumber: 'PO-2026-0197', supplierName: 'Nippon Bearings Lanka', orderDate: '2026-12-09', grandTotal: 1840000, currency: 'LKR', status: 'PENDING_APPROVAL', createdByName: 'Saman Kumara' },
      { id: 'po-3', poNumber: 'PO-2026-0196', supplierName: 'Asia Industrial Imports', orderDate: '2026-12-08', grandTotal: 3820000, currency: 'LKR', status: 'APPROVED', createdByName: 'Amila Jayawardena' },
      { id: 'po-4', poNumber: 'PO-2026-0195', supplierName: 'Lanka Cable & Wire Ltd', orderDate: '2026-12-06', grandTotal: 2910000, currency: 'LKR', status: 'PARTIALLY_RECEIVED', createdByName: 'Amila Jayawardena' },
      { id: 'po-5', poNumber: 'PO-2026-0194', supplierName: 'Bosch Industrial Partners', orderDate: '2026-12-04', grandTotal: 6450000, currency: 'LKR', status: 'COMPLETED', createdByName: 'Saman Kumara' },
      { id: 'po-6', poNumber: 'PO-2026-0193', supplierName: 'Ceylon Fasteners (Pvt) Ltd', orderDate: '2026-12-03', grandTotal: 960000, currency: 'LKR', status: 'DRAFT', createdByName: 'Amila Jayawardena' },
    ],
    actionQueue: isManager
      ? [
          { id: 'po-1', poNumber: 'PO-2026-0198', supplierName: 'Shenzhen PowerTools Co.', grandTotal: 4250000, status: 'PENDING_VERIFICATION', createdByName: 'Amila Jayawardena', queueBadge: 'Verify Now' },
          { id: 'po-7', poNumber: 'PO-2026-0199', supplierName: 'Lanka Cable & Wire Ltd', grandTotal: 1620000, status: 'PENDING_VERIFICATION', createdByName: 'Amila Jayawardena', queueBadge: 'Verify Now' },
          { id: 'po-8', poNumber: 'PO-2026-0200', supplierName: 'Colombo Hydraulic Corp', grandTotal: 890000, status: 'PENDING_VERIFICATION', createdByName: 'Nuwan Perera', queueBadge: 'Verify Now' },
          { id: 'po-9', poNumber: 'PO-2026-0201', supplierName: 'Nippon Bearings Lanka', grandTotal: 1340000, status: 'PENDING_VERIFICATION', createdByName: 'Nuwan Perera', queueBadge: 'Verify Now' },
        ]
      : [
          { id: 'po-6', poNumber: 'PO-2026-0193', supplierName: 'Ceylon Fasteners (Pvt) Ltd', grandTotal: 960000, status: 'DRAFT', createdByName: 'You', queueBadge: 'Draft · Finish & Submit' },
          { id: 'po-10', poNumber: 'PO-2026-0191', supplierName: 'Metro Weld Supplies', grandTotal: 540000, status: 'REJECTED', createdByName: 'You', queueBadge: 'Rejected · Revise' },
          { id: 'po-1', poNumber: 'PO-2026-0198', supplierName: 'Shenzhen PowerTools Co.', grandTotal: 4250000, status: 'PENDING_VERIFICATION', createdByName: 'You', queueBadge: 'With Purchasing Mgr' },
        ],
    keySuppliers: [
      { id: 'sup-1', name: 'Shenzhen PowerTools Co.', supplierCode: 'SUP-001', paymentTerms: 'NET_30', status: 'ACTIVE', poCount: 8 },
      { id: 'sup-2', name: 'Nippon Bearings Lanka', supplierCode: 'SUP-004', paymentTerms: 'NET_45', status: 'ACTIVE', poCount: 6 },
      { id: 'sup-3', name: 'Asia Industrial Imports', supplierCode: 'SUP-007', paymentTerms: 'NET_30', status: 'ACTIVE', poCount: 5 },
      { id: 'sup-4', name: 'Lanka Cable & Wire Ltd', supplierCode: 'SUP-011', paymentTerms: 'NET_15', status: 'ACTIVE', poCount: 5 },
    ],
  };
}

export function getMockShowroomManagerDashboard(): ShowroomManagerDashboardResponse {
  return {
    generatedAt: new Date().toISOString(),
    dailyTokenStatus: {
      hasActiveToken: true,
      tokenHint: '••••84K2',
      issuedAt: 'Today, 08:30 AM',
      expiresAt: 'Today, 11:59 PM',
    },
    kpis: {
      openSessionsCount: 2,
      totalTerminalsCount: 2,
      expectedDrawerCash: 268500,
      pendingApprovalsCount: 2,
      todayNetSales: 784500,
      todayTransactionsCount: 27,
      todayRefundsTotal: 18500,
    },
    activeAndPendingSessions: [
      {
        id: 'sess-1',
        sessionNumber: 'POS-20261211-01',
        terminalName: 'Showroom Counter 01',
        cashierName: 'Dilshan Perera',
        status: 'OPEN',
        netSales: 492000,
        drawerCash: 174500,
        openedAt: '08:42 AM',
      },
      {
        id: 'sess-2',
        sessionNumber: 'POS-20261211-02',
        terminalName: 'Showroom Counter 02',
        cashierName: 'Nethmi Fernando',
        status: 'OPEN',
        netSales: 292500,
        drawerCash: 94000,
        openedAt: '09:05 AM',
      },
      {
        id: 'sess-3',
        sessionNumber: 'POS-20261210-02',
        terminalName: 'Showroom Counter 01',
        cashierName: 'Dilshan Perera',
        status: 'PENDING_VARIANCE_APPROVAL',
        netSales: 615000,
        drawerCash: 211500,
        openedAt: 'Yesterday',
      },
    ],
    pendingWarrantyReplacements: [
      {
        id: 'wc-1',
        claimNumber: 'WCL-2026-0041',
        customerName: 'Kamal Jayasinghe (Walk-in)',
        productName: 'Impact Drill 800W Pro',
        replacementProductName: 'Impact Drill 800W Pro (Reserved)',
        approvedAt: 'Today, 09:20 AM',
      },
      {
        id: 'wc-2',
        claimNumber: 'WCL-2026-0039',
        customerName: 'Lanka Electrical Superstore',
        productName: 'Angle Grinder 115mm HD',
        replacementProductName: 'Angle Grinder 115mm HD (Reserved)',
        approvedAt: 'Yesterday',
      },
    ],
    pendingCashMovements: [
      {
        id: 'cm-1',
        movementNumber: 'PCM-2026-0114',
        type: 'CASH_OUT',
        amount: 45000,
        requestedByName: 'Dilshan Perera',
        reason: 'Midday safe drop — drawer cash threshold reached',
      },
    ],
  };
}

export function getMockInventoryDashboard(
  role: 'STOCK_KEEPER' | 'STOCK_MANAGER',
): InventoryDashboardResponse {
  const isManager = role === 'STOCK_MANAGER';
  return {
    role,
    generatedAt: new Date().toISOString(),
    stages: {
      available: 4820,
      reserved: 645,
      dispatch: 218,
      delivered: 312,
      sold: 14280,
      damaged: 47,
      scrapOff: 19,
      totalSkuCount: 164,
      ...(isManager ? { totalStockValue: 68420000, damagedStockValue: 742000 } : {}),
      lowStockCount: 11,
    },
    kpis: isManager
      ? {
          activeSkusCount: 164,
          availableUnits: 4820,
          reservedUnits: 645,
          grnsPendingVerificationCount: 3,
          dnRejectionsOrCancellationsCount: 2,
          damagedUnitsCount: 47,
          damagedStockValuation: 742000,
        }
      : {
          activeSkusCount: 164,
          availableUnits: 4820,
          reservedUnits: 645,
          draftOrRejectedGrnsCount: 2,
          ordersReadyToDispatchCount: 6,
          inTransitDeliveryNotesCount: 5,
        },
    eligibleOrdersToDispatch: !isManager
      ? [
          { id: 'ord-d1', orderNumber: 'SO-2026-0418', customerName: 'Lanka Electrical Superstore', scheduledDeliveryDate: '2026-12-11', remainingUnits: 24 },
          { id: 'ord-d2', orderNumber: 'SO-2026-0417', customerName: 'Muthurajawela Engineering', scheduledDeliveryDate: '2026-12-11', remainingUnits: 12 },
          { id: 'ord-d3', orderNumber: 'SO-2026-0415', customerName: 'Nugegoda Industrial Mart', scheduledDeliveryDate: '2026-12-12', remainingUnits: 18 },
          { id: 'ord-d4', orderNumber: 'SO-2026-0413', customerName: 'Kandy Mega Electricals', scheduledDeliveryDate: '2026-12-12', remainingUnits: 30 },
          { id: 'ord-d5', orderNumber: 'SO-2026-0410', customerName: 'Southern Builders Depot', scheduledDeliveryDate: '2026-12-13', remainingUnits: 9 },
        ]
      : undefined,
    keeperGrns: !isManager
      ? [
          { id: 'grn-k1', grnNumber: 'GRN-2026-0092', poNumber: 'PO-2026-0196', supplierName: 'Asia Industrial Imports', status: 'DRAFT', receivedDate: '2026-12-11', itemsCount: 6 },
          { id: 'grn-k2', grnNumber: 'GRN-2026-0090', poNumber: 'PO-2026-0195', supplierName: 'Lanka Cable & Wire Ltd', status: 'STOCK_MANAGER_REJECTED', receivedDate: '2026-12-10', itemsCount: 4 },
          { id: 'grn-k3', grnNumber: 'GRN-2026-0089', poNumber: 'PO-2026-0194', supplierName: 'Bosch Industrial Partners', status: 'PENDING_STOCK_MANAGER_APPROVAL', receivedDate: '2026-12-09', itemsCount: 9 },
        ]
      : undefined,
    lowStockWatch: [
      { productId: 'p-1', sku: 'DRL-800W-PRO', name: 'Impact Drill 800W Pro', availableQuantity: 2, reservedQuantity: 6 },
      { productId: 'p-2', sku: 'GRD-115-HD', name: 'Angle Grinder 115mm HD', availableQuantity: 3, reservedQuantity: 4 },
      { productId: 'p-3', sku: 'WLD-200A-INV', name: 'Inverter Welder 200A', availableQuantity: 4, reservedQuantity: 2 },
      { productId: 'p-4', sku: 'BLW-600W-IND', name: 'Industrial Air Blower 600W', availableQuantity: 5, reservedQuantity: 3 },
    ],
    pendingGrnVerifications: isManager
      ? [
          { id: 'grn-m1', grnNumber: 'GRN-2026-0089', poNumber: 'PO-2026-0194', supplierName: 'Bosch Industrial Partners', receivedDate: '2026-12-10', totalUnits: 145, receivedByName: 'Nuwan Storekeeper' },
          { id: 'grn-m2', grnNumber: 'GRN-2026-0087', poNumber: 'PO-2026-0192', supplierName: 'Nippon Bearings Lanka', receivedDate: '2026-12-09', totalUnits: 80, receivedByName: 'Nuwan Storekeeper' },
          { id: 'grn-m3', grnNumber: 'GRN-2026-0086', poNumber: 'PO-2026-0189', supplierName: 'Shenzhen PowerTools Co.', receivedDate: '2026-12-08', totalUnits: 210, receivedByName: 'Chathura Keeper' },
        ]
      : undefined,
    pendingDeliveryDecisions: isManager
      ? [
          { id: 'dn-m1', dnNumber: 'DN-2026-0314', orderNumber: 'SO-2026-0404', customerName: 'Alpha Industrial Supplies', status: 'REJECTION_PENDING_APPROVAL', affectedUnits: 3, submittedAt: 'Today, 10:05 AM' },
          { id: 'dn-m2', dnNumber: 'DN-2026-0311', orderNumber: 'SO-2026-0398', customerName: 'Kottawa Power Tools', status: 'CANCELLATION_PENDING', affectedUnits: 8, submittedAt: 'Yesterday' },
        ]
      : undefined,
    damagedStockWatch: isManager
      ? [
          { productId: 'p-1', sku: 'DRL-800W-PRO', name: 'Impact Drill 800W Pro', damagedQuantity: 14, estimatedValue: 266000 },
          { productId: 'p-5', sku: 'CMP-50L-AIR', name: 'Air Compressor 50L Oil-Free', damagedQuantity: 6, estimatedValue: 234000 },
          { productId: 'p-2', sku: 'GRD-115-HD', name: 'Angle Grinder 115mm HD', damagedQuantity: 18, estimatedValue: 162000 },
          { productId: 'p-6', sku: 'SAW-185-CIR', name: 'Circular Saw 185mm', damagedQuantity: 9, estimatedValue: 80000 },
        ]
      : undefined,
  };
}
