import { useState } from 'react';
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
      {keys.map((k, idx) => (
        <span key={`${k}-${idx}`} className="inline-flex items-center">
          {idx > 0 && <span className="mx-[1px] text-[8px] opacity-50">+</span>}
          <kbd className="rounded-[3px] border border-current/20 bg-current/[0.06] px-1 py-[1px] text-[9px] font-normal leading-none">
            {formatShortcutKey(k)}
          </kbd>
        </span>
      ))}
    </span>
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

  const allItems: ShortcutItem[] = [
    ...shortcuts,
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

      <Dialog open={open} onOpenChange={setOpen} size="md">
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Keyboard className="h-4 w-4 text-primary" />
              {title}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Use these keyboard shortcuts to navigate and submit faster.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {allItems.map((item, idx) => (
              <div
                key={`${item.keys.join('+')}-${idx}`}
                className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
              >
                <span className="text-slate-700 font-medium">{item.description}</span>
                <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[11px] font-semibold text-slate-700">
                  {item.keys.map((k, kIdx) => (
                    <span key={`${k}-${kIdx}`} className="inline-flex items-center">
                      {kIdx > 0 && <span className="mx-0.5 text-slate-400">+</span>}
                      <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 shadow-2xs">
                        {formatShortcutKey(k)}
                      </kbd>
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
