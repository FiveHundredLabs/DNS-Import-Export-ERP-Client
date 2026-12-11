import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { extractErrorMessage } from '../../../../api/client';

export function DashboardLoadingSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="space-y-6 animate-pulse">
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: cards }).map((_, idx) => (
          <Skeleton key={idx} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Skeleton className="lg:col-span-8 h-80 w-full rounded-2xl" />
        <Skeleton className="lg:col-span-4 h-80 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function DashboardErrorState({
  error,
  onRetry,
  title = 'Unable to load dashboard metrics',
}: {
  error: unknown;
  onRetry: () => void;
  title?: string;
}) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <div>
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
          {extractErrorMessage(error) || 'An unexpected error occurred while fetching live ERP metrics.'}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={onRetry}
        className="h-9 rounded-xl text-xs font-semibold gap-1.5"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>Try Again</span>
      </Button>
    </div>
  );
}
