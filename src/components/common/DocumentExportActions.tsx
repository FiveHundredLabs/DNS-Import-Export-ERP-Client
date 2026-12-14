import { useState } from 'react';
import { FileDown, Printer, Sheet } from 'lucide-react';
import { toast } from 'sonner';
import { extractErrorMessage } from '../../api/client';
import { exportDocument } from '../../services/documentExport';
import type { ExportFormat, LoadExportDocument } from '../../services/documentExport';
import { Button } from '../ui/button';

interface DocumentExportActionsProps {
  load: LoadExportDocument;
  disabled?: boolean;
  formats?: readonly ExportFormat[];
}

const actions = [
  { format: 'print', label: 'Print', Icon: Printer },
  { format: 'pdf', label: 'Export PDF', Icon: FileDown },
  { format: 'excel', label: 'Export Excel', Icon: Sheet },
] as const;

export function DocumentExportActions({ load, disabled, formats }: DocumentExportActionsProps) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);

  const run = async (format: ExportFormat) => {
    setBusy(format);
    try {
      await exportDocument(load, format);
    } catch (error) {
      toast.error(extractErrorMessage(error, 'The export could not be generated.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden" aria-label="Document exports" aria-busy={Boolean(busy)}>
      {actions.filter(({ format }) => !formats || formats.includes(format)).map(({ format, label, Icon }) => (
        <Button key={format} type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs"
          disabled={disabled || Boolean(busy)} onClick={() => void run(format)}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {busy === format ? 'Preparing…' : label}
        </Button>
      ))}
    </div>
  );
}
