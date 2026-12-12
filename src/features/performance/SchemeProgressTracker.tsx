import React from 'react';
import { CommissionSchemeRecord } from '../../api/commissions/commissions.types';
import { formatCurrency } from '../../utils/formatters';
import { Badge } from '../../components/ui/badge';
import { CheckCircle2, DollarSign, Layers, Sparkles, Target } from 'lucide-react';

interface SchemeProgressTrackerProps {
  actualSales: number;
  clearedCollections: number;
  targetAmount: number;
  scheme: CommissionSchemeRecord;
  applicableRateOrTier: string;
  explanation: string;
}

export function SchemeProgressTracker({
  actualSales,
  clearedCollections,
  targetAmount,
  scheme,
  applicableRateOrTier,
  explanation,
}: SchemeProgressTrackerProps) {
  const scenario = scheme.activeScenario;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
            {scenario === 'TIER_BASED' ? (
              <Layers className="h-5 w-5" />
            ) : scenario === 'TARGET_BASED' ? (
              <Target className="h-5 w-5" />
            ) : (
              <DollarSign className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Active Incentive Scheme:{' '}
              {scenario === 'TIER_BASED'
                ? 'Tier-Based Sales Milestone'
                : scenario === 'TARGET_BASED'
                  ? 'Target Threshold & Surplus Incentive'
                  : 'Collection-Linked Commission'}
            </h3>
            <p className="text-xs text-slate-500">{explanation}</p>
          </div>
        </div>

        <Badge
          variant="outline"
          className="text-xs bg-slate-50 text-slate-700 border-slate-200 font-medium w-fit"
        >
          {applicableRateOrTier}
        </Badge>
      </div>

      {scenario === 'TIER_BASED' && (
        <div className="space-y-4 pt-1">
          {(() => {
            const tiers = [...(scheme.tiers || [])].sort(
              (a, b) => a.minSalesAmount - b.minSalesAmount,
            );
            let reachedIdx = -1;
            for (let i = 0; i < tiers.length; i++) {
              if (actualSales >= tiers[i].minSalesAmount) reachedIdx = i;
            }
            const currentTier = reachedIdx >= 0 ? tiers[reachedIdx] : null;
            const nextTier = reachedIdx < tiers.length - 1 ? tiers[reachedIdx + 1] : null;
            const maxTierAmount = tiers.length > 0 ? tiers[tiers.length - 1].minSalesAmount : 1;
            const progressPct = Math.min(Math.round((actualSales / (maxTierAmount || 1)) * 100), 100);

            return (
              <>
                <div className="relative pt-6 pb-4">
                  <div className="absolute top-10 left-4 right-4 h-2 bg-slate-100 rounded-full" />
                  <div
                    className="absolute top-10 left-4 h-2 bg-indigo-600 rounded-full transition-all duration-500"
                    style={{ width: `calc(${progressPct}% - 2rem)` }}
                  />
                  <div className="relative flex justify-between items-start gap-2">
                    {tiers.map((tier, idx) => {
                      const isReached = actualSales >= tier.minSalesAmount;
                      const isCurrent = reachedIdx === idx;
                      return (
                        <div
                          key={tier.id ?? idx}
                          className="flex flex-col items-center text-center flex-1 min-w-0 px-1"
                        >
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs ${
                              isReached
                                ? 'bg-emerald-600 text-white ring-4 ring-emerald-100'
                                : 'bg-white border-2 border-slate-300 text-slate-500'
                            } ${isCurrent ? 'ring-4 ring-indigo-200 border-indigo-600' : ''}`}
                          >
                            {isReached ? <CheckCircle2 className="h-5 w-5" /> : `T${idx + 1}`}
                          </div>
                          <div className="mt-2 space-y-0.5">
                            <p
                              className={`text-xs font-semibold truncate ${
                                isReached ? 'text-emerald-700' : 'text-slate-700'
                              }`}
                            >
                              {tier.tierLabel}
                            </p>
                            <p className="text-[11px] text-slate-500 font-medium">
                              ≥ {formatCurrency(tier.minSalesAmount)}
                            </p>
                            <Badge
                              variant="secondary"
                              className={`text-[10px] px-1.5 py-0 mt-0.5 ${
                                isReached
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {formatCurrency(tier.commissionReward)}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-100 flex items-start gap-3">
                  <Sparkles className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
                  <div className="text-xs text-indigo-900 leading-relaxed">
                    {nextTier ? (
                      currentTier ? (
                        <span>
                          Unlocked <strong>{currentTier.tierLabel}</strong> (
                          {formatCurrency(currentTier.commissionReward)}). Generate{' '}
                          <strong>{formatCurrency(nextTier.minSalesAmount - actualSales)}</strong>{' '}
                          more in qualifying sales to unlock <strong>{nextTier.tierLabel}</strong> (
                          {formatCurrency(nextTier.commissionReward)}).
                        </span>
                      ) : (
                        <span>
                          Generate{' '}
                          <strong>{formatCurrency(nextTier.minSalesAmount - actualSales)}</strong>{' '}
                          in qualifying sales to unlock <strong>{nextTier.tierLabel}</strong> (
                          {formatCurrency(nextTier.commissionReward)}).
                        </span>
                      )
                    ) : (
                      <span>
                        <strong>Maximum Tier Achieved!</strong> You have unlocked the highest
                        milestone ({formatCurrency(currentTier?.commissionReward ?? 0)}).
                      </span>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {scenario === 'TARGET_BASED' && (
        <div className="space-y-3">
          {(() => {
            const effectiveTarget = targetAmount || scheme.targetSalesAmount || 0;
            const pct = effectiveTarget > 0 ? Math.round((actualSales / effectiveTarget) * 100) : 0;
            const surplus = Math.max(0, actualSales - effectiveTarget);
            return (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">
                    Target: <strong className="text-slate-900">{formatCurrency(effectiveTarget)}</strong>
                  </span>
                  <span className="font-mono font-bold text-indigo-700">{pct}% Achieved</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      pct >= 100 ? 'bg-emerald-600' : 'bg-indigo-600'
                    }`}
                    style={{ width: `${Math.min(pct, 100)}%` }}
                  />
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
                  {surplus > 0 ? (
                    <span className="text-emerald-700 font-semibold">
                      Target Exceeded by {formatCurrency(surplus)} — earning{' '}
                      {scheme.targetCommissionPercentage ?? 0}% on{' '}
                      {scheme.applyOnSurplusOnly ? 'surplus sales' : 'total sales'}.
                    </span>
                  ) : (
                    <span>
                      Remaining to target:{' '}
                      <strong className="text-slate-900">
                        {formatCurrency(Math.max(0, effectiveTarget - actualSales))}
                      </strong>
                      .
                    </span>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {scenario === 'COLLECTION_BASED' && (
        <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-900 space-y-1">
          <div>
            <strong>Cleared Collections:</strong> {formatCurrency(clearedCollections)} at{' '}
            <strong>{scheme.collectionPercentage ?? 0}%</strong> commission rate.
          </div>
          <p className="text-[11px] text-emerald-800">
            Note: Cash &amp; Bank Transfers qualify once approved by Finance; Cheques qualify only
            after bank clearance.
          </p>
        </div>
      )}
    </div>
  );
}
