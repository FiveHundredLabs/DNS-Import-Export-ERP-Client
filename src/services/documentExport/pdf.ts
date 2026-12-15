import { jsPDF } from 'jspdf';
import { dnsLogo } from './dnsLogo';
import { displayValue, exportCompany, printedAt } from './model';
import type { DocumentTable, ExportDocument, ExportValue } from './model';

const brand = {
  accent: '#2E3B4B',
  ink: '#171A1D',
  muted: '#555B62',
  panel: '#F3F4F5',
  rule: '#D5D8DB',
};

export function buildPdf(document: ExportDocument, date = new Date()) {
  // PDF exports retain the established A4 portrait layout; workbook orientation is handled separately.
  const pdf = new jsPDF({ format: 'a4', unit: 'pt', orientation: 'portrait', compress: true });
  const company = document.company ?? exportCompany;
  const logo = company === exportCompany ? `data:image/jpeg;base64,${dnsLogo}` : null;
  pdf.setProperties({ title: document.title, author: company });
  pdf.setCreationDate(date);

  const margin = 36;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight();
  const bottom = pageHeight - 62;
  const lineHeight = 11;
  const padding = 5;
  const accent = document.theme?.primary ?? brand.accent;
  const panel = document.theme?.soft ?? brand.panel;
  let y = margin;

  function font(size: number, bold = false, color = brand.ink) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
  }

  function wrap(text: string, availableWidth: number): string[] {
    return pdf.splitTextToSize(text, availableWidth);
  }

  function header(continued = false) {
    pdf.setDrawColor(accent).setLineWidth(continued ? 0.65 : 1.5).line(margin, y, margin + width, y);
    y += continued ? 12 : 16;

    const logoSize = continued ? 24 : 36;
    if (logo) {
      pdf.addImage(logo, 'JPEG', margin, y, logoSize, logoSize, 'dns-logo');
    }
    const left = logo ? margin + logoSize + 12 : margin;
    const textWidth = width - (left - margin);
    font(9, true, brand.muted);
    pdf.text(company, left, y + 9);
    const titleSize = continued ? 13 : 24;
    font(titleSize, true);
    const title = wrap(document.title, textWidth);
    pdf.text(title, left, y + 12 + titleSize, { lineHeightFactor: 1.12 });
    y += Math.max(logoSize, 15 + title.length * titleSize * 1.12) + (continued ? 12 : 18);
  }

  function newPage() {
    pdf.addPage();
    y = margin;
    header(true);
  }

  function drawDetails() {
    const details = (document.details ?? []).filter(([, value]) => value != null && String(value).trim() !== '');
    const gap = 10;
    const cellWidth = (width - gap) / 2;
    for (let index = 0; index < details.length; index += 2) {
      const pair = details.slice(index, index + 2);
      font(10, true);
      const values = pair.map(([, value]) => wrap(displayValue(value), cellWidth - 8));
      const lineCount = Math.max(...values.map((lines) => lines.length));
      for (let offset = 0; offset < lineCount;) {
        if (y + 35 > bottom) newPage();
        const take = Math.min(lineCount - offset, Math.floor((bottom - y - 23) / 12));
        const height = 23 + take * 12;
        pair.forEach(([label], column) => {
          const lines = values[column].slice(offset, offset + take);
          if (!lines.length) return;
          const x = margin + column * (cellWidth + gap);
          font(8, true, brand.muted);
          pdf.text(label.toUpperCase(), x, y + 9);
          font(10, true);
          pdf.text(lines, x, y + 23, { lineHeightFactor: 1.2 });
        });
        y += height;
        pdf.setDrawColor(brand.rule).setLineWidth(0.4).line(margin, y, margin + width, y);
        y += 8;
        offset += take;
      }
    }
  }

  header();
  drawDetails();
  if (document.pdfAmount) {
    if (y + 39 > bottom) newPage();
    pdf.setDrawColor(accent).setLineWidth(0.8).line(margin, y, margin + width, y);
    font(10, true);
    pdf.text(document.pdfAmount.label, margin, y + 23);
    font(17, true);
    pdf.text(`LKR ${displayValue(document.pdfAmount.amount, 'amount')}`, margin + width, y + 23, { align: 'right' });
    y += 32;
    pdf.setDrawColor(brand.rule).setLineWidth(0.4).line(margin, y, margin + width, y);
    y += 7;
  }

  function drawTable(table: DocumentTable) {
    const { columns, rows } = table.pdf ?? table;
    if (!columns.length) return;
    const totalWeight = columns.reduce((sum, column) => sum + (column.width ?? 1), 0);
    const widths = columns.map((column) => width * (column.width ?? 1) / totalWeight);
    if (widths.some((columnWidth) => !Number.isFinite(columnWidth) || columnWidth < 24)) {
      throw new Error('This table is too wide for the PDF layout. Reduce the columns or use Excel.');
    }

    const wrapRow = (row: readonly ExportValue[], heading = false, emphasized = false) => {
      font(8.5, heading || emphasized);
      return columns.map((column, index) =>
        wrap(displayValue(row[index], heading ? undefined : column.format), widths[index] - padding * 2),
      );
    };
    const drawRow = (lines: string[][], height: number, heading = false, emphasized = false) => {
      if (heading || emphasized) {
        pdf.setFillColor(heading ? accent : panel).rect(margin, y, width, height, 'F');
      }
      font(8.5, heading || emphasized, heading ? '#FFFFFF' : brand.ink);
      let x = margin;
      lines.forEach((cell, index) => {
        const numeric = Boolean(columns[index].format);
        cell.forEach((line, lineIndex) => {
          pdf.text(line, numeric ? x + widths[index] - padding : x + padding,
            y + padding + 8 + lineIndex * lineHeight, { align: numeric ? 'right' : 'left' });
        });
        x += widths[index];
      });
      y += height;
      pdf.setDrawColor(brand.rule).setLineWidth(0.35).line(margin, y, margin + width, y);
    };

    const headers = wrapRow(columns.map((column) => column.label), true);
    const rowLineCount = (lines: string[][]) => Math.max(1, ...lines.map((cell) => cell.length));
    const rowHeight = (lines: number) => lines * lineHeight + padding * 2;
    const headerHeight = rowHeight(rowLineCount(headers));
    font(11, true);
    const heading = wrap(table.title, width);
    const continuedHeading = wrap(`${table.title} (continued)`, width);
    const headingHeight = (lines: string[]) => lines.length * 14 + 7;
    const drawHeading = (lines: string[]) => {
      font(11, true);
      pdf.text(lines, margin, y + 11, { lineHeightFactor: 14 / 11 });
      y += headingHeight(lines);
      drawRow(headers, headerHeight, true);
    };
    const firstRowLines = rows[0] ? rowLineCount(wrapRow(rows[0], false, table.emphasizeRows?.includes(0))) : 1;
    const minimumHeight = rowHeight(firstRowLines <= 12 ? firstRowLines : 3);
    if (y + 14 + headingHeight(heading) + headerHeight + minimumHeight > bottom) newPage();
    else y += 14;
    drawHeading(heading);

    if (!rows.length) {
      font(9, false, brand.muted);
      pdf.text('No records for this selection.', margin + padding, y + 15);
      y += 22;
    }

    const available = () => Math.floor((bottom - y - padding * 2) / lineHeight);
    const continuation = () => {
      newPage();
      drawHeading(continuedHeading);
      if (available() < 1) throw new Error('This table needs shorter headings to fit on a PDF page.');
    };
    rows.forEach((row, index) => {
      const emphasized = table.emphasizeRows?.includes(index) ?? false;
      const lines = wrapRow(row, false, emphasized);
      const count = rowLineCount(lines);
      if (count > available() && (available() < 3 || count <= 12)) continuation();
      // Split unusually tall rows across pages without dropping text.
      for (let offset = 0; offset < count;) {
        if (available() <= 0) continuation();
        const take = Math.min(count - offset, available());
        drawRow(lines.map((cell) => cell.slice(offset, offset + take)), rowHeight(take), false, emphasized);
        offset += take;
      }
    });
  }

  document.tables.forEach(drawTable);

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    const footerY = pageHeight - 36;
    pdf.setDrawColor(brand.rule).setLineWidth(0.6).line(margin, footerY - 12, margin + width, footerY - 12);
    font(8, false, brand.muted);
    if (page === pageCount) pdf.text(`System generated | Printed ${printedAt(date)}`, margin, footerY);
    else pdf.text(company, margin, footerY);
    pdf.text(`Page ${page} of ${pageCount}`, margin + width, footerY, { align: 'right' });
  }
  return pdf;
}
