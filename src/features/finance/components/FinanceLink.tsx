import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '../../../utils/cn';

export function FinanceLink({
  variant = 'default',
  className,
  ...props
}: LinkProps & { variant?: 'default' | 'outline' | 'ghost' }) {
  return (
    <Link
      className={cn(
        'inline-flex min-h-9 items-center justify-center rounded-md px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        variant === 'default' && 'bg-primary text-primary-foreground hover:bg-primary-hover',
        variant === 'outline' && 'border bg-background hover:bg-muted',
        variant === 'ghost' && 'hover:bg-muted',
        className,
      )}
      {...props}
    />
  );
}
