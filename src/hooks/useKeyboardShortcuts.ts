import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';

export interface ShortcutItem {
  /** Human-readable keys to show in hints / help dialog, e.g. ['Ctrl', 'Enter'] or ['Alt', 'A'] */
  keys: string[];
  /** Concise label describing what the shortcut does */
  description: string;
  /** Optional category grouping in the shortcuts reference dialog */
  category?: string;
}

export interface ShortcutBinding extends Partial<ShortcutItem> {
  /** KeyboardEvent.key value (case-insensitive for letters, exact for Enter/Escape/ArrowDown) */
  key: string;
  ctrlOrMeta?: boolean;
  alt?: boolean;
  shift?: boolean;
  /** Allow firing while focused inside input/textarea/select (default: true for modifier shortcuts, false for bare keys) */
  allowInInput?: boolean;
  /** Alias for allowInInput */
  allowInInputs?: boolean;
  /** Disable binding dynamically (e.g., based on permissions or step) */
  disabled?: boolean;
  /** Enable binding dynamically (alternative to disabled; defaults to true) */
  enabled?: boolean;
  handler: (event: KeyboardEvent) => void;
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

export function formatShortcutKey(key: string): string {
  if (key === 'Ctrl' && isMacPlatform()) return '⌘';
  if (key === 'Alt' && isMacPlatform()) return '⌥';
  return key;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Matches FinanceLayout's Ctrl+Enter / Cmd+Enter form submission convention.
 * Attach to any <form onKeyDown={submitFormOnCtrlEnter}> or container.
 */
export function submitFormOnCtrlEnter(event: ReactKeyboardEvent<HTMLElement>) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.nativeEvent.isComposing ||
    event.key !== 'Enter' ||
    !(event.ctrlKey || event.metaKey) ||
    event.altKey ||
    event.shiftKey ||
    !(event.target instanceof HTMLElement)
  ) {
    return;
  }

  const form = event.target.closest('form');
  if (!form) return;
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  const submitter = Array.from(form.elements).find(
    (control): control is HTMLButtonElement | HTMLInputElement =>
      (control instanceof HTMLButtonElement || control instanceof HTMLInputElement) &&
      control.type === 'submit' &&
      !control.matches(':disabled') &&
      !control.hidden &&
      (isJsdom || control.getClientRects().length > 0),
  );
  if (!submitter) return;

  event.preventDefault();
  form.requestSubmit(submitter);
}

/**
 * Registers workflow-scoped keyboard shortcuts safely without overriding
 * standard browser shortcuts or firing bare keys while typing in inputs.
 */
export function useKeyboardShortcuts(
  bindings: ShortcutBinding[],
  enabled = true,
) {
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return;

      const editable = isEditableElement(event.target);
      const eventKeyLower = event.key.toLowerCase();

      for (const binding of bindingsRef.current) {
        if (binding.disabled || binding.enabled === false) continue;

        const keyMatch =
          binding.key.length === 1
            ? eventKeyLower === binding.key.toLowerCase()
            : event.key === binding.key;
        if (!keyMatch) continue;

        const wantCtrlOrMeta = Boolean(binding.ctrlOrMeta);
        const hasCtrlOrMeta = event.ctrlKey || event.metaKey;
        if (wantCtrlOrMeta !== hasCtrlOrMeta) continue;

        const wantAlt = Boolean(binding.alt);
        if (wantAlt !== event.altKey) continue;

        const wantShift = Boolean(binding.shift);
        // Allow Shift for '?' where Shift is needed on standard keyboards
        if (binding.key !== '?' && wantShift !== event.shiftKey) continue;

        const hasModifier = wantCtrlOrMeta || wantAlt;
        const allowInInput =
          binding.allowInInput ?? binding.allowInInputs ?? (hasModifier || binding.key === 'Escape');
        if (editable && !allowInInput) continue;

        event.preventDefault();
        binding.handler(event);
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
