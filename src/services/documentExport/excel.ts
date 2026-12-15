import { strToU8, zipSync } from 'fflate';
import { exportCompany, exportNumberFormat, exportOrientation, printedAt } from './model';
import type { DocumentTable, ExportDocument, ExportValue } from './model';

const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function escapeXml(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function columnName(index: number): string {
  return index < 26
    ? String.fromCharCode(65 + index)
    : columnName(Math.floor(index / 26) - 1) + columnName(index % 26);
}

function cell(row: number, column: number, value: ExportValue, style: number): string {
  const attrs = `r="${columnName(column)}${row}" s="${style}"`;
  if (value == null) return `<c ${attrs}/>`;
  if (typeof value === 'boolean') return `<c ${attrs} t="b"><v>${Number(value)}</v></c>`;
  if (typeof value === 'number' && Number.isFinite(value)) return `<c ${attrs}><v>${value}</v></c>`;
  // Explicit string cells preserve identifiers and keep formula-like input as literal text.
  const text = escapeXml(String(value).replace(/_x[0-9a-f]{4}_/gi, (token) => '_x005F_' + token.slice(1)));
  return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function styles(theme?: ExportDocument['theme']) {
  const primary = (theme?.primary ?? '#E8EDF2').replace('#', '');
  const titleColor = (theme?.primary ?? '#202B38').replace('#', '');
  const headerColor = theme ? 'FFFFFF' : '202B38';
  return `<styleSheet xmlns="${spreadsheet}">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="${exportNumberFormat}"/></numFmts>
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF202B38"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FF${titleColor}"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF202B38"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF${headerColor}"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF${primary}"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function worksheet(document: ExportDocument, table: DocumentTable, date: Date) {
  const widths = table.columns.map((column) => Math.max(column.label.length + 4, Math.min(55, 19 * (column.width ?? 1))));
  const lastColumn = columnName(widths.length - 1);
  const rows: string[] = [];
  const merges: string[] = [];
  const addHeading = (text: string, style = 0) => {
    const row = rows.length + 1;
    const textWidth = Math.max(1, widths.reduce((total, width) => total + width, 0) * 0.8);
    const height = Math.min(408, (style === 1 ? 23 : 16) * Math.max(1, Math.ceil(text.length / textWidth)));
    rows.push(`<row r="${row}" ht="${height}" customHeight="1">${cell(row, 0, text, style)}</row>`);
    if (widths.length > 1) merges.push(`<mergeCell ref="A${row}:${lastColumn}${row}"/>`);
  };
  addHeading(document.company ?? exportCompany);
  addHeading(document.title, 1);
  for (const [label, value] of document.details ?? []) {
    if (value != null && value !== '') addHeading(`${label}: ${value}`);
  }
  addHeading(table.title, 5);
  const header = rows.length + 1;
  rows.push(`<row r="${header}" ht="21" customHeight="1">${table.columns.map((column, i) => cell(header, i, column.label, 2)).join('')}</row>`);

  for (const values of table.rows) {
    const row = rows.length + 1;
    let wrap = 1;
    const cells = table.columns.map((column, i) => {
      const value = values[i];
      if (typeof value === 'string') {
        const capacity = Math.floor(widths[i] * 0.84);
        const lines = value.split(/\r?\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / capacity)), 0);
        wrap = Math.max(wrap, lines);
      }
      const style = column.format === 'amount' ? 3 : column.format === 'integer' ? 4 : 0;
      return cell(row, i, value, typeof value === 'number' ? style : 0);
    });
    rows.push(`<row r="${row}" ht="${Math.min(408, 16 * wrap)}" customHeight="1">${cells.join('')}</row>`);
  }
  if (!table.rows.length) addHeading('No records for this selection.');
  const lastDataRow = rows.length;
  rows.push(`<row r="${rows.length + 1}"/>`);
  addHeading(`System generated | Printed ${printedAt(date)}`);

  return {
    header,
    xml: `<worksheet xmlns="${spreadsheet}">
      <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${lastColumn}${rows.length}"/>
      <sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${header}" topLeftCell="A${header + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <sheetFormatPr defaultRowHeight="16"/><cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>
      <sheetData>${rows.join('')}</sheetData>
      ${table.rows.length ? `<autoFilter ref="A${header}:${lastColumn}${lastDataRow}"/>` : ''}
      ${merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : ''}
      <pageMargins left="0.4" right="0.4" top="0.55" bottom="0.55" header="0.2" footer="0.25"/>
      <pageSetup paperSize="9" orientation="${exportOrientation(document)}" fitToWidth="1" fitToHeight="0"/>
      <headerFooter><oddFooter>&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter>
    </worksheet>`,
  };
}

export function buildExcel(document: ExportDocument, date = new Date()) {
  const tables = document.tables.filter((table) => table.columns.length);
  if (!tables.length) throw new Error('The export requires at least one data table.');

  const files: Record<string, Uint8Array> = {};
  const add = (path: string, xml: string) => { files[path] = strToU8(declaration + xml); };
  const names: string[] = [];
  const sheets = tables.map((table, index) => {
    if (table.columns.length > 16_384 || table.rows.length + (document.details?.length ?? 0) + 8 > 1_048_576) {
      throw new Error('This report exceeds Excel worksheet limits. Use a smaller date range.');
    }
    const base = table.title.replace(/[:\\/?*\[\]'\u0000-\u001F]/g, '').trim() || 'Data';
    let name = base.slice(0, 31);
    for (let suffix = 2; names.some((other) => other.toLowerCase() === name.toLowerCase()); suffix++) {
      const ending = ` (${suffix})`;
      name = base.slice(0, 31 - ending.length) + ending;
    }
    names.push(name);
    const result = worksheet(document, table, date);
    add(`xl/worksheets/sheet${index + 1}.xml`, result.xml);
    return { id: index + 1, name: escapeXml(name), header: result.header };
  });

  add('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    ${sheets.map(({ id }) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
  </Types>`);
  const rels = (body: string) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
  add('_rels/.rels', rels(`<Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/>`));
  add('xl/_rels/workbook.xml.rels', rels(
    sheets.map(({ id }) => `<Relationship Id="rId${id}" Type="${relationships}/worksheet" Target="worksheets/sheet${id}.xml"/>`).join('')
    + `<Relationship Id="rIdStyles" Type="${relationships}/styles" Target="styles.xml"/>`,
  ));
  add('xl/workbook.xml', `<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}">
    <bookViews><workbookView/></bookViews>
    <sheets>${sheets.map(({ id, name }) => `<sheet name="${name}" sheetId="${id}" r:id="rId${id}"/>`).join('')}</sheets>
    <definedNames>${sheets.map(({ id, name, header }) => `<definedName name="_xlnm.Print_Titles" localSheetId="${id - 1}">'${name}'!$${header}:$${header}</definedName>`).join('')}</definedNames>
  </workbook>`);
  add('xl/styles.xml', styles(document.theme));
  return new Uint8Array(zipSync(files)).buffer;
}
