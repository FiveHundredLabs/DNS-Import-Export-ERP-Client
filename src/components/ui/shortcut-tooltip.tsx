import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  formatShortcutKey,
  parseShortcutKeys,
  toAriaKeyShortcuts,
} from '../../hooks/useKeyboardShortcuts';

export interface ShortcutTooltipAnchorProps {
  shortcut?: string | string[];
  label?: string;
  side?: 'top' | 'bottom';
  disabled?: boolean;
}

interface TooltipCoords {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

const VIEWPORT_PADDING = 8;
const OFFSET_PX = 8;

export function ShortcutTooltipPortal({
  anchorEl,
  open,
  keys,
  label,
  preferredSide = 'top',
  id,
}: {
  anchorEl: HTMLElement | null;
  open: boolean;
  keys: string[];
  label?: string;
  preferredSide?: 'top' | 'bottom';
  id: string;
}) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const computePosition = useCallback(() => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const tipEl = tooltipRef.current;
    const tipWidth = tipEl?.offsetWidth || 140;
    const tipHeight = tipEl?.offsetHeight || 30;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;

    let placement: 'top' | 'bottom' = preferredSide;
    if (preferredSide === 'top' && rect.top < tipHeight + OFFSET_PX + VIEWPORT_PADDING) {
      placement = 'bottom';
    } else if (
      preferredSide === 'bottom' &&
      vh - rect.bottom < tipHeight + OFFSET_PX + VIEWPORT_PADDING
    ) {
      placement = 'top';
    }

    const rawLeft = rect.left + rect.width / 2 - tipWidth / 2;
    const left = Math.max(
      VIEWPORT_PADDING,
      Math.min(rawLeft, vw - tipWidth - VIEWPORT_PADDING),
    );
    const top =
      placement === 'top'
        ? Math.max(VIEWPORT_PADDING, rect.top - tipHeight - OFFSET_PX)
        : Math.min(vh - tipHeight - VIEWPORT_PADDING, rect.bottom + OFFSET_PX);

    setCoords({ top, left, placement });
  }, [anchorEl, preferredSide]);

  useLayoutEffect(() => {
    if (!open || !anchorEl) {
      setCoords(null);
      return;
    }
    computePosition();
    const raf = window.requestAnimationFrame(computePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, anchorEl, computePosition, keys.join('+'), label]);

  if (!open || !anchorEl || keys.length === 0 || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={tooltipRef}
      id={id}
      role="tooltip"
      style={{
        position: 'fixed',
        top: coords ? `${coords.top}px` : '-9999px',
        left: coords ? `${coords.left}px` : '-9999px',
        visibility: coords ? 'visible' : 'hidden',
      }}
      className="z-[120] pointer-events-none select-none inline-flex items-center gap-2 rounded-lg border border-slate-700/90 bg-slate-900/95 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-lg backdrop-blur-xs animate-in fade-in duration-100"
    >
      {label && <span className="text-slate-200 whitespace-nowrap">{label}</span>}
      <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-white">
        {keys.map((k, idx) =>
          k === 'then' ? (
            <span key={`then-${idx}`} className="mx-0.5 font-sans text-[9px] font-normal text-slate-400">
              then
            </span>
          ) : (
            <span key={`${k}-${idx}`} className="inline-flex items-center">
              {idx > 0 && keys[idx - 1] !== 'then' && (
                <span className="mx-0.5 text-[9px] text-slate-400">+</span>
              )}
              <kbd className="rounded border border-white/20 bg-white/15 px-1.5 py-0.5 leading-none text-white">
                {formatShortcutKey(k)}
              </kbd>
            </span>
          ),
        )}
      </span>
    </div>,
    document.body,
  );
}

/**
 * Lightweight hover & keyboard-focus hook that mounts a portal tooltip ONLY while active.
 * Keeps idle DOM footprint at zero and prevents overflow clipping inside modals/tables.
 */
export function useShortcutTooltip({
  shortcut,
  ariaKeyShortcuts,
  label,
  side = 'top',
  disabled = false,
}: {
  shortcut?: string | string[];
  ariaKeyShortcuts?: string;
  label?: string;
  side?: 'top' | 'bottom';
  disabled?: boolean;
}) {
  const keys = parseShortcutKeys(shortcut ?? ariaKeyShortcuts);
  const hasShortcut = !disabled && keys.length > 0;
  const [open, setOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!hasShortcut && open) {
      setOpen(false);
    }
  }, [hasShortcut, open]);

  const show = useCallback(
    (el: HTMLElement | null) => {
      if (!hasShortcut || !el) return;
      setAnchorEl(el);
      setOpen(true);
    },
    [hasShortcut],
  );

  const hide = useCallback(() => {
    setOpen(false);
  }, []);

  const resolvedAriaKeyShortcuts =
    ariaKeyShortcuts || (shortcut ? toAriaKeyShortcuts(shortcut) : undefined);

  const tooltipPortal = hasShortcut ? (
    <ShortcutTooltipPortal
      anchorEl={anchorEl}
      open={open}
      keys={keys}
      label={label}
      preferredSide={side}
      id={tooltipId}
    />
  ) : null;

  return {
    hasShortcut,
    open,
    keys,
    tooltipId: open && hasShortcut ? tooltipId : undefined,
    resolvedAriaKeyShortcuts,
    show,
    hide,
    tooltipPortal,
  };
}

/**
 * Wrapper for native <button> or <Link> triggers that aren't using <Button>.
 * Clones the single child element cleanly without introducing an extra DOM wrapper.
 */
export function ShortcutTooltip({
  shortcut,
  label,
  side = 'top',
  disabled = false,
  children,
}: ShortcutTooltipAnchorProps & {
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}) {
  const existingAria = children.props['aria-keyshortcuts'];
  const {
    hasShortcut,
    tooltipId,
    resolvedAriaKeyShortcuts,
    show,
    hide,
    tooltipPortal,
  } = useShortcutTooltip({
    shortcut,
    ariaKeyShortcuts: existingAria,
    label,
    side,
    disabled,
  });

  if (!hasShortcut) {
    return children;
  }

  const child = React.cloneElement(children, {
    'aria-keyshortcuts': existingAria ?? resolvedAriaKeyShortcuts,
    'aria-describedby': tooltipId
      ? [children.props['aria-describedby'], tooltipId].filter(Boolean).join(' ')
      : children.props['aria-describedby'],
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      children.props.onMouseEnter?.(e);
      show(e.currentTarget);
    },
    onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
      children.props.onMouseLeave?.(e);
      hide();
    },
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      children.props.onFocus?.(e);
      show(e.currentTarget);
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      children.props.onBlur?.(e);
      hide();
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      children.props.onPointerDown?.(e);
      hide();
    },
  });

  return (
    <>
      {child}
      {tooltipPortal}
    </>
  );
}
