import * as React from 'react';
import { cn } from '../../utils/cn';
import { useShortcutTooltip } from './shortcut-tooltip';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'success';
  size?: 'default' | 'sm' | 'xs' | 'lg' | 'icon' | 'icon-sm';
  /** Keyboard shortcut shown in a sleek hover/focus tooltip (never rendered inline inside the button) */
  shortcut?: string | string[];
  /** Optional tooltip label paired with the shortcut keys (defaults to "Shortcut") */
  shortcutLabel?: string;
  /** Preferred tooltip placement */
  shortcutSide?: 'top' | 'bottom';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'default',
      size = 'default',
      shortcut,
      shortcutLabel,
      shortcutSide = 'top',
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      onPointerDown,
      title,
      'aria-keyshortcuts': ariaKeyShortcuts,
      'aria-describedby': ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const {
      hasShortcut,
      tooltipId,
      resolvedAriaKeyShortcuts,
      show,
      hide,
      tooltipPortal,
    } = useShortcutTooltip({
      shortcut,
      ariaKeyShortcuts,
      label: shortcutLabel ?? (title || 'Shortcut'),
      side: shortcutSide,
      disabled: Boolean(props.disabled),
    });

    const combinedDescribedBy = tooltipId
      ? [ariaDescribedBy, tooltipId].filter(Boolean).join(' ')
      : ariaDescribedBy;

    return (
      <>
        <button
          ref={ref}
          title={hasShortcut ? undefined : title}
          aria-keyshortcuts={ariaKeyShortcuts ?? resolvedAriaKeyShortcuts}
          aria-describedby={combinedDescribedBy}
          onMouseEnter={(e) => {
            onMouseEnter?.(e);
            if (hasShortcut) show(e.currentTarget);
          }}
          onMouseLeave={(e) => {
            onMouseLeave?.(e);
            if (hasShortcut) hide();
          }}
          onFocus={(e) => {
            onFocus?.(e);
            if (hasShortcut) show(e.currentTarget);
          }}
          onBlur={(e) => {
            onBlur?.(e);
            if (hasShortcut) hide();
          }}
          onPointerDown={(e) => {
            onPointerDown?.(e);
            if (hasShortcut) hide();
          }}
          className={cn(
            'inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none shadow-xs',
            variant === 'default' && 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-sm active:bg-primary-active',
            variant === 'success' && 'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 shadow-sm focus-visible:ring-emerald-500',
            variant === 'destructive' && 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
            variant === 'outline' && 'border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900',
            variant === 'secondary' && 'bg-slate-100 text-slate-800 hover:bg-slate-200/80',
            variant === 'ghost' && 'hover:bg-slate-100 hover:text-slate-900 shadow-none',
            variant === 'link' && 'text-primary underline-offset-4 hover:underline shadow-none',
            size === 'default' && 'h-9 px-4 py-2 text-sm',
            size === 'sm' && 'h-8 rounded-md px-3 text-xs',
            size === 'xs' && 'h-7 rounded-md px-2 text-xs',
            size === 'lg' && 'h-11 rounded-md px-8 text-base',
            size === 'icon' && 'h-9 w-9 rounded-md',
            size === 'icon-sm' && 'h-7 w-7 rounded-md p-0',
            className,
          )}
          {...props}
        />
        {tooltipPortal}
      </>
    );
  },
);
Button.displayName = 'Button';
