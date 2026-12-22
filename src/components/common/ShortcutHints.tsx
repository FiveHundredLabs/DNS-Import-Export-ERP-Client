import { useMemo, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import {
  formatShortcutKey,
  useKeyboardShortcuts,
  type ShortcutItem,
} from '../../hooks/useKeyboardShortcuts';
import { useAuth } from '../../hooks/useAuth';
import { getAuthorizedGlobalShortcuts } from '../../hooks/useGlobalErpShortcuts';
import { cn } from '../../utils/cn';

export function ShortcutKbd({
  keys,
  className,
}: {
  keys: string[];
  className?: string;
}) {
  return (
    <span
      className={cn(
        'hidden sm:inline-flex items-center gap-0.5 font-mono text-[9px] font-normal tracking-tight opacity-55',
        className,
      )}
      aria-hidden="true"
    >
      {keys.map((k, idx) =>
        k === 'then' ? (
          <span key={`then-${idx}`} className="mx-0.5 text-[8px] font-sans opacity-60">
            then
          </span>
        ) : (
          <span key={`${k}-${idx}`} className="inline-flex items-center">
            {idx > 0 && keys[idx - 1] !== 'then' && (
              <span className="mx-[1px] text-[8px] opacity-50">+</span>
            )}
            <kbd className="rounded-[3px] border border-current/20 bg-current/[0.06] px-1 py-[1px] text-[9px] font-normal leading-none">
              {formatShortcutKey(k)}
            </kbd>
          </span>
        ),
      )}
    </span>
  );
}

function ShortcutsHelpModal({
  open,
  onOpenChange,
  title,
  shortcuts,
  includeGlobal = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  shortcuts: ShortcutItem[];
  includeGlobal?: boolean;
}) {
  const { role, hasPermission } = useAuth();

  const groupedSections = useMemo(() => {
    const pageItems: ShortcutItem[] = shortcuts.map((item) => ({
      ...item,
      category: item.category || 'Page Shortcuts',
    }));

    const globalItems: ShortcutItem[] = includeGlobal
      ? getAuthorizedGlobalShortcuts(role, hasPermission)
      : [];

    const generalItems: ShortcutItem[] = [
      {
        keys: ['Alt', '/'],
        description: 'Open or close this shortcuts guide',
        category: 'General',
      },
      {
        keys: ['Esc'],
        description: 'Close open dialogs or dropdown menus',
        category: 'General',
      },
    ];

    const allItems = [...pageItems, ...globalItems, ...generalItems];
    const groups = new Map<string, ShortcutItem[]>();
    for (const item of allItems) {
      const cat = item.category || 'General';
      const existing = groups.get(cat);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(cat, [item]);
      }
    }
    return [...groups.entries()];
  }, [shortcuts, includeGlobal, role, hasPermission]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="md">
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Keyboard className="h-4 w-4 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Role-authorized keyboard shortcuts to navigate and work faster without browser conflicts.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 max-h-[65vh] overflow-y-auto space-y-3 pr-1">
          {groupedSections.map(([category, items]) => (
            <div key={category} className="space-y-1">
              <p className="px-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                {category}
              </p>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {items.map((item, idx) => (
                  <div
                    key={`${category}-${item.keys.join('+')}-${idx}`}
                    className="flex items-center justify-between gap-4 px-3.5 py-2 text-xs"
                  >
                    <span className="text-slate-700 font-medium">{item.description}</span>
                    <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[11px] font-semibold text-slate-700">
                      {item.keys.map((k, kIdx) =>
                        k === 'then' ? (
                          <span key={`then-${kIdx}`} className="mx-0.5 text-[10px] font-sans font-normal text-slate-400">
                            then
                          </span>
                        ) : (
                          <span key={`${k}-${kIdx}`} className="inline-flex items-center">
                            {kIdx > 0 && item.keys[kIdx - 1] !== 'then' && (
                              <span className="mx-0.5 text-slate-400">+</span>
                            )}
                            <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 shadow-2xs">
                              {formatShortcutKey(k)}
                            </kbd>
                          </span>
                        ),
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ShortcutsHelpButton({
  shortcuts,
  title = 'Keyboard Shortcuts',
  className,
}: {
  shortcuts: ShortcutItem[];
  title?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useKeyboardShortcuts(
    [
      {
        key: '/',
        alt: true,
        keys: ['Alt', '/'],
        description: 'View keyboard shortcuts',
        allowInInput: true,
        handler: () => setOpen((prev) => !prev),
      },
      {
        key: '?',
        keys: ['?'],
        description: 'View keyboard shortcuts',
        allowInInput: false,
        handler: () => setOpen((prev) => !prev),
      },
    ],
    true,
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Alt+/"
        className={cn(
          'h-8 gap-1.5 text-xs text-slate-600 hover:text-slate-900 bg-white',
          className,
        )}
        title="View keyboard shortcuts (Alt + /)"
      >
        <Keyboard className="h-3.5 w-3.5 text-slate-500" />
        <span className="hidden md:inline">Shortcuts</span>
        <ShortcutKbd keys={['Alt', '/']} />
      </Button>

      <ShortcutsHelpModal
        open={open}
        onOpenChange={setOpen}
        title={title}
        shortcuts={shortcuts}
      />
    </>
  );
}

export function GlobalShortcutsHeaderButton({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  useKeyboardShortcuts(
    [
      {
        key: '/',
        alt: true,
        allowInInput: true,
        enabled: !disabled,
        handler: () => {
          // Defer to a page-level ShortcutsHelpButton when one is mounted
          if (document.querySelector('main [aria-keyshortcuts="Alt+/"]')) return;
          setOpen((prev) => !prev);
        },
      },
      {
        key: '?',
        allowInInput: false,
        enabled: !disabled,
        handler: () => {
          if (document.querySelector('main [aria-keyshortcuts="Alt+/"]')) return;
          setOpen((prev) => !prev);
        },
      },
    ],
    !disabled,
  );

  if (disabled) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-primary-foreground/80 hover:bg-primary-foreground/15 hover:text-primary-foreground transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-foreground shrink-0 cursor-pointer"
        title="Keyboard Shortcuts (Alt + / or ?)"
        aria-label="Keyboard shortcuts"
      >
        <Keyboard className="h-[17px] w-[17px]" strokeWidth={1.5} />
      </button>

      <ShortcutsHelpModal
        open={open}
        onOpenChange={setOpen}
        title="ERP Keyboard Shortcuts"
        shortcuts={[]}
      />
    </>
  );
}
