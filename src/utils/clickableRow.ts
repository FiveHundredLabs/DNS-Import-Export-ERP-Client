import type React from 'react';

const INTERACTIVE_ROW_TARGET_SELECTOR = [
  'a',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="menuitem"]',
  '[role="combobox"]',
  '[role="option"]',
  '[data-row-click-ignore="true"]',
].join(', ');

export const CLICKABLE_ROW_CLASS =
  'cursor-pointer transition-colors hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40';

export function shouldIgnoreRowClick(event: React.MouseEvent<HTMLElement>): boolean {
  if (event.defaultPrevented) return true;
  if (event.button !== 0) return true;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return true;

  const selection = typeof window !== 'undefined' ? window.getSelection?.() : null;
  if (selection && selection.toString().trim().length > 0) return true;

  const target = event.target as HTMLElement | null;
  if (!target) return false;

  const interactiveAncestor = target.closest(INTERACTIVE_ROW_TARGET_SELECTOR);
  if (interactiveAncestor && interactiveAncestor !== event.currentTarget) {
    return true;
  }

  return false;
}

export interface ClickableRowOptions {
  disabled?: boolean;
  ariaLabel?: string;
}

export function getClickableRowProps<T extends HTMLElement = HTMLTableRowElement>(
  onActivate: () => void,
  options?: ClickableRowOptions,
): {
  tabIndex?: number;
  'aria-label'?: string;
  onClick?: (event: React.MouseEvent<T>) => void;
  onKeyDown?: (event: React.KeyboardEvent<T>) => void;
} {
  if (options?.disabled) {
    return {};
  }

  return {
    tabIndex: 0,
    ...(options?.ariaLabel ? { 'aria-label': options.ariaLabel } : {}),
    onClick: (event: React.MouseEvent<T>) => {
      if (shouldIgnoreRowClick(event)) return;
      onActivate();
    },
    onKeyDown: (event: React.KeyboardEvent<T>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onActivate();
      }
    },
  };
}
