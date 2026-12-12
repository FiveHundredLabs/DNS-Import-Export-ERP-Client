import { Link, useLocation, type LinkProps } from 'react-router-dom';
import { buildEntryNavigationState, getOriginalReturnTo, getReturnLabel } from '../../../utils/navigationContext';
import { cn } from '../../../utils/cn';

export function FinanceLink({
  variant = 'default',
  className,
  fromLabel,
  state,
  ...props
}: LinkProps & { variant?: 'default' | 'outline' | 'ghost'; fromLabel?: string }) {
  const location = useLocation();
  const previous = getOriginalReturnTo(location.state, location.pathname + location.search);
  const origin = fromLabel ? {
    ...buildEntryNavigationState(location, fromLabel),
    financeParentState: previous ? { returnTo: previous, returnLabel: getReturnLabel(location.state, 'previous screen') } : undefined,
  } : undefined;
  return (
    <Link
      state={state ?? origin}
      className={cn(
        'inline-flex min-h-9 items-center justify-center rounded-lg px-3.5 py-2 text-center text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        variant === 'default' && 'bg-primary text-primary-foreground hover:bg-primary-hover',
        variant === 'outline' && 'border bg-background hover:bg-muted',
        variant === 'ghost' && 'hover:bg-muted',
        className,
      )}
      {...props}
    />
  );
}
