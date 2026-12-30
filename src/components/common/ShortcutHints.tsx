import { useMemo, useState } from 'react';
import { HelpCircle, Keyboard, Search, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { ShortcutTooltip } from '../ui/shortcut-tooltip';
import {
  formatShortcutKey,
  useActivePageShortcuts,
  useKeyboardShortcuts,
  type ShortcutItem,
} from '../../hooks/useKeyboardShortcuts';
import { useAuth } from '../../hooks/useAuth';
import { getAuthorizedGlobalShortcuts } from '../../hooks/useGlobalErpShortcuts';

function KeycapSequence({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[11px] font-semibold text-slate-700">
      {keys.map((k, kIdx) =>
        k === 'then' ? (
          <span key={`then-${kIdx}`} className="mx-0.5 text-[10px] font-sans font-normal text-slate-400">
            then
          </span>
        ) : (
          <span key={`${k}-${kIdx}`} className="inline-flex items-center">
            {kIdx > 0 && keys[kIdx - 1] !== 'then' && (
              <span className="mx-0.5 text-slate-400">+</span>
            )}
            <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 shadow-2xs">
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
  title = 'ERP Keyboard Shortcuts',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
}) {
  const { role, hasPermission } = useAuth();
  const activePageGroups = useActivePageShortcuts();
  const [searchQuery, setSearchQuery] = useState('');

  const groupedSections = useMemo(() => {
    const groups = new Map<string, { items: ShortcutItem[]; isContextual?: boolean }>();

    const addItem = (category: string, item: ShortcutItem, isContextual = false) => {
      const existing = groups.get(category);
      if (existing) {
        // Deduplicate identical key + description within the same category
        const keySig = `${item.keys.join('+').toLowerCase()}::${item.description.toLowerCase()}`;
        const alreadyPresent = existing.items.some(
          (i) => `${i.keys.join('+').toLowerCase()}::${i.description.toLowerCase()}` === keySig,
        );
        if (!alreadyPresent) {
          existing.items.push(item);
        }
      } else {
        groups.set(category, { items: [item], isContextual });
      }
    };

    // 1. Contextual shortcuts registered by the currently open page / dialog
    for (const group of activePageGroups) {
      const sectionName = `Current Page — ${group.title}`;
      for (const item of group.shortcuts) {
        addItem(sectionName, item, true);
      }
    }

    // 2. Role-authorized global ERP shortcuts organized by module
    const globalItems = getAuthorizedGlobalShortcuts(role, hasPermission);
    for (const item of globalItems) {
      addItem(item.category || 'General & Utilities', item, false);
    }

    // 3. Universal help & escape shortcuts
    addItem('General & Utilities', {
      keys: ['?'],
      description: 'Open or close Keyboard Shortcuts help',
      category: 'General & Utilities',
    });
    addItem('General & Utilities', {
      keys: ['Alt', '/'],
      description: 'Open or close Keyboard Shortcuts help (works anywhere)',
      category: 'General & Utilities',
    });
    addItem('General & Utilities', {
      keys: ['Esc'],
      description: 'Close open dialogs or dropdown menus',
      category: 'General & Utilities',
    });

    const term = searchQuery.trim().toLowerCase();
    const entries = Array.from(groups.entries());
    if (!term) return entries;

    return entries
      .map(([category, group]) => {
        const categoryMatches = category.toLowerCase().includes(term);
        const filtered = categoryMatches
          ? group.items
          : group.items.filter(
              (item) =>
                item.description.toLowerCase().includes(term) ||
                item.keys.join(' ').toLowerCase().includes(term),
            );
        return [category, { ...group, items: filtered }] as const;
      })
      .filter(([, group]) => group.items.length > 0);
  }, [activePageGroups, role, hasPermission, searchQuery]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSearchQuery('');
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} size="xl" className="p-0 overflow-hidden">
      <DialogContent className="flex flex-1 min-h-0 flex-col space-y-0">
        <div className="p-5 pb-3 border-b border-slate-100 shrink-0">
          <DialogHeader className="mb-3">
            <DialogTitle className="flex items-center gap-2 text-base">
              <Keyboard className="h-4 w-4 text-primary" />
              {title}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Hover any action button to view its shortcut.
            </DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter shortcuts by action, module, or key..."
              aria-label="Filter keyboard shortcuts"
              className="h-9 pl-8 pr-8 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear shortcut filter"
                className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] p-5 pt-3.5 space-y-3.5">
          {groupedSections.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              No shortcuts match &ldquo;{searchQuery.trim()}&rdquo;.
            </div>
          ) : (
            groupedSections.map(([category, group]) => (
              <div key={category} className="space-y-1.5">
                <p
                  className={
                    group.isContextual
                      ? 'px-1 text-[10.5px] font-bold uppercase tracking-wider text-primary'
                      : 'px-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400'
                  }
                >
                  {category}
                </p>
                <div
                  className={
                    group.isContextual
                      ? 'divide-y divide-primary/10 rounded-lg border border-primary/25 bg-primary/[0.02]'
                      : 'divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white'
                  }
                >
                  {group.items.map((item, idx) => (
                    <div
                      key={`${category}-${item.keys.join('+')}-${idx}`}
                      className="flex items-center justify-between gap-4 px-3.5 py-2 text-xs"
                    >
                      <span className="text-slate-700 font-medium">{item.description}</span>
                      <KeycapSequence keys={item.keys} />
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Centralized "?" header icon that opens the unified ERP Keyboard Shortcuts popup.
 * Triggered by clicking the "?" icon, pressing "?" outside inputs, or pressing Alt + /.
 */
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
        handler: () => setOpen((prev) => !prev),
      },
      {
        key: '?',
        allowInInput: false,
        enabled: !disabled,
        handler: () => setOpen((prev) => !prev),
      },
    ],
    !disabled,
  );

  if (disabled) return null;

  return (
    <>
      <ShortcutTooltip shortcut={['?']} label="Keyboard Shortcuts" side="bottom">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-primary-foreground/80 hover:bg-primary-foreground/15 hover:text-primary-foreground transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary-foreground shrink-0 cursor-pointer"
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts="? Alt+/"
        >
          <HelpCircle className="h-[17px] w-[17px]" strokeWidth={1.75} />
        </button>
      </ShortcutTooltip>

      <ShortcutsHelpModal
        open={open}
        onOpenChange={setOpen}
        title="ERP Keyboard Shortcuts"
      />
    </>
  );
}
