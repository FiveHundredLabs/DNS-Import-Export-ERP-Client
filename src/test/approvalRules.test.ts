import { describe, it, expect } from 'vitest';
import {
  determineCustomerApprovalRoute,
  determinePriceApprovalRoute,
  canApproveCustomerStage,
} from '../rules/approvalRules';

describe('Approval Hierarchy Rules', () => {
  it('keeps terms at the configured thresholds in the Sales Manager stage', () => {
    expect(determineCustomerApprovalRoute(24, 425000, 24, 425000, 'SALES_MANAGER'))
      .toMatchObject({ targetRole: 'SALES_MANAGER', isExceptional: false });
  });

  it('routes a Sales Manager’s elevated terms to Manager at or below twice the configured limit', () => {
    const route = determineCustomerApprovalRoute(25, 850000, 24, 425000, 'SALES_MANAGER');
    expect(route).toMatchObject({ targetRole: 'MANAGER', isExceptional: true });
    expect(route.reason).toContain('Credit days');
  });

  it('routes a Sales Manager’s limit above twice the configured limit to Director', () => {
    expect(determineCustomerApprovalRoute(24, 850001, 24, 425000, 'SALES_MANAGER'))
      .toMatchObject({ targetRole: 'DIRECTOR', isExceptional: true });
  });

  it('mandates Director approval if proposed price margin is below 15%', () => {
    // Cost 1000, proposed 1100 -> Margin = (100 / 1100) * 100 = 9.09% < 15%
    const route = determinePriceApprovalRoute(1000, 1200, 1100);
    expect(route.requiresDirectorApproval).toBe(true);
    expect(route.marginPercentage).toBeLessThan(15);
  });

  it('routes a Sales Manager selecting PREMIUM or PLATINUM loyalty level to Manager or Director even within default credit terms', () => {
    const premiumRoute = determineCustomerApprovalRoute(24, 425000, 24, 425000, 'SALES_MANAGER', 'PREMIUM');
    expect(premiumRoute).toMatchObject({ targetRole: 'MANAGER', isExceptional: true });
    expect(premiumRoute.reason).toContain('Loyalty level');

    const platinumRoute = determineCustomerApprovalRoute(24, 425000, 24, 425000, 'SALES_MANAGER', 'PLATINUM');
    expect(platinumRoute).toMatchObject({ targetRole: 'DIRECTOR', isExceptional: true });
    expect(platinumRoute.reason).toContain('Loyalty level');
  });

  it('permits Director and Manager to approve any customer stage', () => {
    expect(canApproveCustomerStage('DIRECTOR', 'PENDING_SALES_REVIEW')).toBe(true);
    expect(canApproveCustomerStage('DIRECTOR', 'PENDING_MANAGER_APPROVAL')).toBe(true);
    expect(canApproveCustomerStage('DIRECTOR', 'PENDING_DIRECTOR_APPROVAL')).toBe(true);
    expect(canApproveCustomerStage('MANAGER', 'PENDING_SALES_REVIEW')).toBe(true);
    expect(canApproveCustomerStage('MANAGER', 'PENDING_MANAGER_APPROVAL')).toBe(true);
    expect(canApproveCustomerStage('MANAGER', 'PENDING_DIRECTOR_APPROVAL')).toBe(true);
  });

  it('restricts Sales Rep from approving customer stages', () => {
    expect(canApproveCustomerStage('SALES_REP', 'PENDING_MANAGER_APPROVAL')).toBe(false);
  });
});
