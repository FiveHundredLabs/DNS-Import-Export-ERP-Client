import { FileText } from 'lucide-react';
import type { ReactNode } from 'react';

export function FinanceEmptyState({ title, children, action, compact = false }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`finance-empty-state ${compact ? 'finance-empty-compact' : ''}`}>
      <span className="finance-empty-icon"><FileText size={compact ? 16 : 21} aria-hidden /></span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
