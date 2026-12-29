import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

export interface ShortcutItem {
  /** Human-readable keys to show in tooltips / help dialog, e.g. ['Ctrl', 'Enter'] or ['Alt', 'A'] */
  keys: string[];
  /** Concise label describing what the shortcut does */
  description: string;
  /** Optional module or category grouping in the shortcuts reference dialog */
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

export interface RegisteredPageShortcutGroup {
  id: symbol;
  title: string;
  shortcuts: ShortcutItem[];
}

// Lightweight pub/sub registry for active page-level shortcuts so the centralized
// "?" help popup always shows contextual shortcuts for the active view without
// mounting separate "Shortcuts" buttons on pages.
const pageShortcutRegistry = new Map<symbol, RegisteredPageShortcutGroup>();
const pageShortcutListeners = new Set<() => void>();
let pageShortcutSnapshot: RegisteredPageShortcutGroup[] = [];

function emitPageShortcutChange() {
  pageShortcutSnapshot = Array.from(pageShortcutRegistry.values());
  pageShortcutListeners.forEach((listener) => listener());
}

function subscribePageShortcuts(listener: () => void): () => void {
  pageShortcutListeners.add(listener);
  return () => {
    pageShortcutListeners.delete(listener);
  };
}

function getPageShortcutsSnapshot(): RegisteredPageShortcutGroup[] {
  return pageShortcutSnapshot;
}

/**
 * Registers contextual shortcuts for the currently mounted page or dialog into
 * the centralized "?" Keyboard Shortcuts help popup.
 */
export function usePageShortcuts(
  shortcuts: ShortcutItem[],
  title = 'Current Page',
  enabled = true,
) {
  const tokenRef = useRef<symbol | null>(null);
  if (!tokenRef.current) {
    tokenRef.current = Symbol('page-shortcuts');
  }

  useEffect(() => {
    const token = tokenRef.current!;
    if (!enabled || shortcuts.length === 0) {
      if (pageShortcutRegistry.delete(token)) {
        emitPageShortcutChange();
      }
      return;
    }

    pageShortcutRegistry.set(token, {
      id: token,
      title,
      shortcuts,
    });
    emitPageShortcutChange();

    return () => {
      if (pageShortcutRegistry.delete(token)) {
        emitPageShortcutChange();
      }
    };
  }, [shortcuts, title, enabled]);
}

export function useActivePageShortcuts(): RegisteredPageShortcutGroup[] {
  return useSyncExternalStore(
    subscribePageShortcuts,
    getPageShortcutsSnapshot,
    getPageShortcutsSnapshot,
  );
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

/**
 * Normalizes a shortcut array or aria-keyshortcuts string (e.g. "Control+Enter Meta+Enter",
 * "Alt+Shift+P", ['Alt', 'A']) into a clean key token list for display.
 */
export function parseShortcutKeys(shortcut: string | string[] | undefined | null): string[] {
  if (!shortcut) return [];
  if (Array.isArray(shortcut)) {
    return shortcut.map((k) => k.trim()).filter(Boolean);
  }

  const trimmed = shortcut.trim();
  if (!trimmed) return [];

  // Handle aria-keyshortcuts space-separated alternatives like "Control+Enter Meta+Enter"
  const alternatives = trimmed.split(/\s+/).filter(Boolean);
  const primary = alternatives[0];
  if (!primary) return [];

  // Handle chord syntax like "G then O"
  if (/\s+then\s+/i.test(trimmed)) {
    return trimmed
      .split(/\s+/)
      .map((part) => (part.toLowerCase() === 'then' ? 'then' : part));
  }

  return primary
    .split('+')
    .map((part) => {
      const normalized = part.trim();
      const lower = normalized.toLowerCase();
      if (lower === 'control' || lower === 'ctrl' || lower === 'meta') return 'Ctrl';
      if (lower === 'alt' || lower === 'option') return 'Alt';
      if (lower === 'shift') return 'Shift';
      if (lower === 'escape' || lower === 'esc') return 'Esc';
      if (lower === 'enter') return 'Enter';
      return normalized.length === 1 ? normalized.toUpperCase() : normalized;
    })
    .filter(Boolean);
}

export function formatShortcutCombo(shortcut: string | string[] | undefined | null): string {
  const keys = parseShortcutKeys(shortcut);
  if (keys.length === 0) return '';
  let out = '';
  for (let i = 0; i < keys.length; i++) {
    const token = keys[i];
    if (token === 'then') {
      out += ' then ';
    } else {
      if (i > 0 && keys[i - 1] !== 'then') {
        out += ' + ';
      }
      out += formatShortcutKey(token);
    }
  }
  return out;
}

export function toAriaKeyShortcuts(shortcut: string | string[] | undefined | null): string | undefined {
  const keys = parseShortcutKeys(shortcut);
  if (keys.length === 0 || keys.includes('then')) return undefined;
  const hasCtrl = keys.includes('Ctrl');
  const mapped = keys.map((k) => (k === 'Ctrl' ? 'Control' : k === 'Esc' ? 'Escape' : k));
  const primary = mapped.join('+');
  if (hasCtrl) {
    const metaVariant = keys.map((k) => (k === 'Ctrl' ? 'Meta' : k === 'Esc' ? 'Escape' : k)).join('+');
    return `${primary} ${metaVariant}`;
  }
  return primary;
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
