import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | 'full';
  maxWidth?: string;
  className?: string;
  bodyClassName?: string;
  closeButtonClassName?: string;
  hideCloseButton?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}

const DialogContext = React.createContext<{ titleId: string } | null>(null);

const sizeClasses: Record<string, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  full: 'max-w-6xl',
};

let openDialogCount = 0;

export function Dialog({
  open,
  onOpenChange,
  children,
  size = 'lg',
  maxWidth,
  className,
  bodyClassName,
  closeButtonClassName,
  hideCloseButton = false,
  ariaLabel,
  ariaLabelledBy,
}: DialogProps) {
  const generatedTitleId = React.useId();
  const titleId = ariaLabelledBy || generatedTitleId;
  React.useEffect(() => {
    if (!open) return;

    openDialogCount += 1;
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openDialogCount = Math.max(0, openDialogCount - 1);
      if (openDialogCount === 0 && typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  const isCustomFrame = Boolean(className && /\bp-0\b/.test(className));
  const hasCustomPadding = Boolean(className && /\bp[xytrbl]?-\S+/.test(className));

  // Prevent outer frame from creating a second scrollbar when callers pass legacy overflow classes
  const sanitizedFrameClassName = className
    ? className.replace(/\boverflow-y-auto\b/g, '').trim()
    : undefined;

  const content = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in-0 duration-150">
      <div
        className="fixed inset-0"
        onClick={() => onOpenChange(false)}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : titleId}
        className={cn(
          'relative z-[101] flex w-full max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl animate-in zoom-in-95',
          maxWidth || sizeClasses[size] || 'max-w-lg',
          sanitizedFrameClassName,
        )}
      >
        {!hideCloseButton && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenChange(false);
            }}
            className={cn(
              'absolute right-3.5 top-3.5 z-50 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/90 bg-white/95 text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer',
              closeButtonClassName,
            )}
            aria-label="Close dialog"
            title="Close (Esc)"
          >
            <X className="h-4 w-4 stroke-[2.25]" />
          </button>
        )}

        <DialogContext.Provider value={{ titleId }}>
          {isCustomFrame ? (
            children
          ) : (
            <div
              className={cn(
                'flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]',
                !hasCustomPadding && 'p-5 sm:p-6',
                bodyClassName,
              )}
            >
              {children}
            </div>
          )}
        </DialogContext.Provider>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col space-y-1 text-left mb-4 pr-10', className)}
      {...props}
    />
  );
}

export function DialogTitle({
  className,
  id,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  const ctx = React.useContext(DialogContext);
  return (
    <h2
      id={id ?? ctx?.titleId}
      className={cn('text-base sm:text-lg font-semibold tracking-tight leading-snug text-slate-900', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('text-xs sm:text-[13px] text-slate-500 leading-relaxed font-normal', className)} {...props} />
  );
}

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end mt-5 pt-4 border-t border-slate-100',
        className,
      )}
      {...props}
    />
  );
}

export function DialogContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('space-y-4 min-w-0', className)} {...props} />;
}
