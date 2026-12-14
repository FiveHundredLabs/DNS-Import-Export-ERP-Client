import { jsPDF } from 'jspdf';
import { displayValue, exportCompany, exportOrientation, printedAt } from './model';
import type { DocumentTable, ExportDocument, ExportValue } from './model';

export function buildPdf(document: ExportDocument, date = new Date()) {
  const pdf = new jsPDF({ format: 'a4', unit: 'pt', orientation: exportOrientation(document), compress: true });
  pdf.setProperties({ title: document.title, author: document.company ?? exportCompany });
  pdf.setCreationDate(date);

  const margin = 36;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight();
  const bottom = pageHeight - 62;
  const lineHeight = 11;
  const padding = 5;
  const ink = '#202B38';
  const rule = '#CFD6DE';
  const theme = document.theme;
  let y = margin;

  function paragraph(text: string, size: number, bold = false, color = ink) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
    const lines = pdf.splitTextToSize(text, width) as string[];
    for (const line of lines) {
      if (y + size + 4 > bottom) newPage();
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
      pdf.text(line, margin, y + size);
      y += size + 4;
    }
  }

  function newPage() {
    pdf.addPage();
    y = margin;
    pdf.setFont('helvetica', 'bold').setFontSize(12).setTextColor(theme?.primary ?? ink);
    const [title] = pdf.splitTextToSize(document.title, width) as string[];
    pdf.text(title ?? '', margin, y + 12);
    y += 24;
  }

  if (theme) {
    pdf.setFillColor(theme.primary).rect(margin, y, width, 4, 'F');
    y += 11;
  }
  paragraph(document.company ?? exportCompany, 10, true, theme?.primary ?? ink);
  paragraph(document.title, 21, true, theme?.primary ?? ink);
  y += 8;
  for (const [label, value] of document.details ?? []) {
    if (value != null && value !== '') paragraph(`${label}: ${displayValue(value)}`, 9);
  }

  function drawTable(table: DocumentTable) {
    if (!table.columns.length) return;
    const totalWeight = table.columns.reduce((sum, column) => sum + (column.width ?? 1), 0);
    const widths = table.columns.map((column) => width * (column.width ?? 1) / totalWeight);
    if (widths.some((columnWidth) => !Number.isFinite(columnWidth) || columnWidth < 24)) {
      throw new Error('This table is too wide for the PDF layout. Reduce the columns or use Excel.');
    }
    const heading = (continued = false) => {
      paragraph(continued ? `${table.title} (continued)` : table.title, 11, true, theme?.primary ?? ink);
      y += 3;
    };
    const wrap = (row: readonly ExportValue[], header = false) => {
      pdf.setFont('helvetica', header ? 'bold' : 'normal').setFontSize(8.5);
      return table.columns.map((column, index) =>
        pdf.splitTextToSize(displayValue(row[index], header ? undefined : column.format), widths[index] - padding * 2) as string[],
      );
    };
    const draw = (lines: string[][], height: number, header = false, shaded = false) => {
      if (header || shaded) {
        pdf.setFillColor(header ? (theme?.primary ?? '#E8EDF2') : (theme?.soft ?? '#F7F9FB')).rect(margin, y, width, height, 'F');
      }
      pdf.setFont('helvetica', header ? 'bold' : 'normal').setFontSize(8.5)
        .setTextColor(header && theme ? '#FFFFFF' : ink);
      let x = margin;
      lines.forEach((cell, index) => {
        const numeric = Boolean(table.columns[index].format);
        cell.forEach((line, lineIndex) => {
          pdf.text(line, numeric ? x + widths[index] - padding : x + padding,
            y + padding + 8 + lineIndex * lineHeight, { align: numeric ? 'right' : 'left' });
        });
        x += widths[index];
      });
      y += height;
      pdf.setDrawColor(rule).setLineWidth(0.35).line(margin, y, margin + width, y);
    };

    const headers = wrap(table.columns.map((column) => column.label), true);
    const headerHeight = Math.max(1, ...headers.map((cell) => cell.length)) * lineHeight + padding * 2;
    pdf.setFont('helvetica', 'bold').setFontSize(11);
    const headingLines = (pdf.splitTextToSize(`${table.title} (continued)`, width) as string[]).length;
    if (margin + 24 + headingLines * 15 + headerHeight + lineHeight + padding * 2 + 3 > bottom) {
      throw new Error('This table needs shorter headings to fit on a PDF page.');
    }
    const firstRow = table.rows[0] ? wrap(table.rows[0]) : [];
    const startHeight = Math.min(3, Math.max(1, ...firstRow.map((cell) => cell.length))) * lineHeight + padding * 2;
    if (y + 10 + 18 + headerHeight + startHeight > bottom) newPage();
    y += 10;
    heading();
    draw(headers, headerHeight, true);

    if (!table.rows.length) {
      y += 5;
      paragraph('No records for this selection.', 9);
    }
    const continuation = () => {
      newPage();
      heading(true);
      draw(headers, headerHeight, true);
    };
    table.rows.forEach((row, rowIndex) => {
      const lines = wrap(row);
      const count = Math.max(1, ...lines.map((cell) => cell.length));
      const available = () => Math.floor((bottom - y - padding * 2) / lineHeight);
      // Keep short rows intact. Split very long rows across pages without dropping text.
      if (count > available() && (available() < 3 || count <= 12)) continuation();
      for (let offset = 0; offset < count;) {
        if (available() <= 0) continuation();
        const take = Math.min(count - offset, available());
        draw(lines.map((cell) => cell.slice(offset, offset + take)), take * lineHeight + padding * 2, false, rowIndex % 2 === 1);
        offset += take;
      }
    });
  }

  document.tables.forEach(drawTable);

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    const footerY = pageHeight - 36;
    pdf.setDrawColor(rule).setLineWidth(0.5).line(margin, footerY - 12, margin + width, footerY - 12);
    pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#4B5968');
    if (page === pageCount) pdf.text(`System generated | Printed ${printedAt(date)}`, margin, footerY);
    pdf.text(`Page ${page} of ${pageCount}`, margin + width, footerY, { align: 'right' });
  }
  return pdf;
}
