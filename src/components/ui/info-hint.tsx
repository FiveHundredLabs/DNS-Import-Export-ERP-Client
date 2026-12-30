import * as React from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface InfoHintProps {
  /** Explanation shown when the user clicks the info icon */
  content: React.ReactNode;
  /** Optional short heading inside the popover */
  title?: string;
  /** Accessible button label */
  label?: string;
  /** Additional classes for the trigger button */
  className?: string;
}

/**
 * Compact clickable information (i) icon that reveals supplementary guidance
 * on demand in a viewport-safe portal popover, keeping forms and modals clean.
 */
export function InfoHint({
  content,
  title,
  label = 'More information',
  className,
}: InfoHintProps) {
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{
    top: number;
    left: number;
    placement: 'bottom' | 'top';
  } | null>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const popoverId = React.useId();

  const updatePosition = React.useCallback(() => {
    const trigger = buttonRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const popoverWidth = Math.min(288, window.innerWidth - 24);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'bottom' | 'top' = spaceBelow < 150 && rect.top > 150 ? 'top' : 'bottom';
    const rawLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const clampedLeft = Math.max(12, Math.min(rawLeft, window.innerWidth - popoverWidth - 12));
    const top = placement === 'bottom' ? rect.bottom + 8 : rect.top - 8;
    setCoords({ top, left: clampedLeft, placement });
  }, []);

  React.useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const popoverNode =
    open && coords ? (
      <div
        ref={popoverRef}
        id={popoverId}
        role="dialog"
        aria-label={title || label}
        style={{
          position: 'fixed',
          top: coords.top,
          left: coords.left,
          transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
        }}
        className="z-[200] w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xl ring-1 ring-slate-900/5 animate-in fade-in-0 zoom-in-95 duration-150"
      >
        {title && (
          <p className="mb-1 text-xs font-semibold text-slate-900 leading-snug">
            {title}
          </p>
        )}
        <div className="text-xs text-slate-600 leading-relaxed">{content}</div>
      </div>
    ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-haspopup="dialog"
        className={cn(
          'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer',
          open && 'bg-primary/10 text-primary',
          className,
        )}
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {popoverNode &&
        (typeof document !== 'undefined'
          ? createPortal(popoverNode, document.body)
          : popoverNode)}
    </>
  );
}
