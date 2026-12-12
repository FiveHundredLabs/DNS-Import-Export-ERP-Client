import type { ExportDocument } from './model';

export { documentTable } from './model';
export type { DocumentColumn, ExportDocument, ExportValue } from './model';

export type ExportFormat = 'print' | 'pdf' | 'excel';
export type LoadExportDocument = () => ExportDocument | Promise<ExportDocument>;

export function downloadExportFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL?.(url), 60_000);
}

export async function exportDocument(load: LoadExportDocument, format: ExportFormat) {
  const printWindow = format === 'print' ? window.open('', '_blank') : null;
  if (printWindow) {
    printWindow.opener = null;
    printWindow.document.title = 'Preparing PDF';
    printWindow.document.body.textContent = 'Preparing PDF…';
  }

  try {
    const report = await load();
    const filename = report.filename.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim() || 'Export';
    if (format === 'excel') {
      const { buildExcel } = await import('./excel');
      const buffer = await buildExcel(report);
      downloadExportFile(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${filename}.xlsx`);
      return;
    }
    const { buildPdf } = await import('./pdf');
    const pdf = buildPdf(report);
    if (printWindow && !printWindow.closed) {
      pdf.autoPrint();
      const url = URL.createObjectURL(pdf.output('blob'));
      printWindow.location.replace(url);
      const monitor = window.setInterval(() => {
        if (printWindow.closed) {
          URL.revokeObjectURL(url);
          window.clearInterval(monitor);
        }
      }, 1000);
    } else {
      downloadExportFile(pdf.output('blob'), `${filename}.pdf`);
    }
  } catch (error) {
    printWindow?.close();
    throw error;
  }
}
