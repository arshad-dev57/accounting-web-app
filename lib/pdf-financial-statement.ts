import jsPDF from 'jspdf';
import autoTable, { type CellInput, type Table } from 'jspdf-autotable';
import type { BalanceSheetLayout } from './balance-sheet-layout-settings';

export type FinancialLayoutStyle = Exclude<BalanceSheetLayout, 'standard'>;
export type FinancialStatementOptions = {
  company: string;
  currency: string;
  fiscalYear?: string;
  showPageNumbers?: boolean;
  preview?: boolean;
};
export type FinancialStatementRow = {
  label: string;
  values?: Array<number | string | null>;
  kind: 'section' | 'item' | 'subtotal' | 'total' | 'major';
};

type FinancialStatementReport = {
  title: string;
  period: string;
  metadata?: string[];
  ledger?: string;
  columns: Array<{ label: string; width: number; align?: 'left' | 'center' | 'right' }>;
  rows: FinancialStatementRow[];
  notices?: Array<string | { label: string; amount: number }>;
};

const design = {
  ledger: { font: 'times', ink: '#151515', rule: '#890a2f', band: '#c7c7c7', total: '#dedede', label: 'Account Description' },
  statement: { font: 'helvetica', ink: '#151515', rule: '#191919', band: '#d9d9d9', total: '#ffffff', label: 'Financial Statement Item' },
  blue: { font: 'helvetica', ink: '#09264b', rule: '#17589b', band: '#cbdfef', total: '#cbdfef', label: 'Account' },
} as const;

export function generateFinancialStatementPdf(
  report: FinancialStatementReport,
  layout: FinancialLayoutStyle,
  options: FinancialStatementOptions
) {
  const style = design[layout];
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }) as jsPDF & { lastAutoTable?: Table };
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 8;
  const right = width - margin;
  const inner = right - margin;
  const ledger = layout === 'ledger';
  const blue = layout === 'blue';
  const columns = report.columns;
  const rowHead = columns.map((column, index) => index === 0 ? column.label || style.label : column.label);
  const currency = options.currency || 'PKR';
  const precision = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const amountFormatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: precision + 3 });
  const formatValue = (value: number | string | null) =>
    typeof value === 'number' ? amountFormatter.format(value / 1000) : value ?? 'N/A';
  let paintedPage = 0;

  function paintPage() {
    const page = doc.getCurrentPageInfo().pageNumber;
    if (page <= paintedPage) return;
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, width, height, 'F');
    if (ledger) {
      doc.setDrawColor('#424242');
      doc.setLineWidth(0.4);
      doc.rect(3.3, 3.3, width - 6.6, height - 6.6);
    }
    paintedPage = page;
  }

  function text(value: string, x: number, y: number, size: number, bold = false, align: 'left' | 'center' | 'right' = 'left', maxWidth = inner) {
    doc.setFont(style.font, bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(bold ? style.ink : '#151515');
    const lines = doc.splitTextToSize(value, maxWidth) as string[];
    doc.text(lines, x, y, { align });
    return y + lines.length * size * 0.41;
  }

  function rule(y: number, weight = 0.35, color = style.rule) {
    doc.setDrawColor(color);
    doc.setLineWidth(weight);
    doc.line(margin, y, right, y);
  }

  paintPage();
  let y: number;
  if (ledger || blue) {
    const x = ledger ? width / 2 : margin;
    const align = ledger ? 'center' : 'left';
    y = text(options.company, x, 17, ledger ? 27 : 28, true, align);
    y = text(report.title, x, y + 3, 33, true, align) - 5;
    rule(y, 0.75);
    y = text(report.period, x, y + 8, 16, false, align);
    y = text(`Amounts in ${currency} thousands`, x, y + 2, 14, false, align) + 5;
    const ledgerDetails = [`Ledger: ${report.ledger || 'General Ledger'}`, ...(report.metadata || [])].join('    |    ');
    if (ledger) y = text(ledgerDetails, margin, y + 3, 13, true) + 1;
    else if (report.metadata?.length) y = text(report.metadata.join('    |    '), margin, y, 10) + 4;
  } else {
    const titleBottom = text(report.title, margin, 18, 28, true, 'left', inner * 0.51);
    const companyBottom = text(options.company, right, 18, 25, true, 'right', inner * 0.46);
    y = text(report.period, margin, Math.max(titleBottom, companyBottom) + 1, 15);
    y = text(`Amounts in ${currency} thousands`, margin, y + 2, 14) + 3;
    rule(y);
    const details = [`Ledger: ${report.ledger || 'General Ledger'}`, options.fiscalYear ? `Fiscal year: ${options.fiscalYear}` : '',
      ...(report.metadata || [])].filter(Boolean).join('    |    ');
    y = text(details, margin + 2, y + 7, 11, true) + 2;
    rule(y);
    y += 8;
  }

  const body = report.rows.map(({ label, values, kind }): CellInput[] => kind === 'section'
    ? [{ content: label, colSpan: columns.length }]
    : [label, ...(values || []).map(formatValue)]);

  autoTable(doc, {
    startY: y,
    margin: { top: 12, left: margin, right: margin, bottom: 19 },
    head: [rowHead],
    body,
    theme: ledger ? 'grid' : 'plain',
    rowPageBreak: 'avoid',
    styles: {
      font: style.font, fontSize: 13, textColor: '#171717', lineColor: '#727272',
      lineWidth: ledger ? 0.2 : 0, overflow: 'linebreak', valign: 'middle',
      cellPadding: { top: 2.45, bottom: 2.45, left: 3.5, right: 3.5 },
    },
    headStyles: { fillColor: style.band, textColor: style.ink, fontStyle: 'bold', fontSize: 13 },
    columnStyles: Object.fromEntries(columns.map((column, index) => [
      index, { cellWidth: inner * column.width, halign: column.align || (index === 0 ? 'left' : 'right') },
    ])),
    willDrawPage: paintPage,
    didParseCell: ({ section, row, column, cell }) => {
      if (section === 'head') {
        cell.styles.halign = columns[column.index]?.align || (column.index === 0 ? 'left' : 'right');
        return;
      }
      const kind = report.rows[row.index]?.kind;
      if (kind === 'item') {
        if (column.index === 0) cell.styles.cellPadding = { left: 7, right: 3, top: 2.45, bottom: 2.45 };
        return;
      }
      cell.styles.fontStyle = 'bold';
      if (kind === 'section') {
        cell.styles.fontSize = 15;
        cell.styles.textColor = style.ink;
        if (!blue) cell.styles.fillColor = style.band;
        cell.styles.cellPadding = { top: 3.1, bottom: 2.6, left: 3.5, right: 3.5 };
      } else if (kind === 'major' || ledger) {
        cell.styles.fillColor = style.total;
      }
      if (kind !== 'section' && layout === 'statement') {
        cell.styles.lineWidth = { top: kind === 'major' ? 0.48 : 0.22, bottom: kind === 'subtotal' ? 0 : 0.3 };
      }
    },
    didDrawCell: ({ section, row, column, cell }) => {
      if (!ledger || section !== 'body' || column.index === 0 || report.rows[row.index]?.kind !== 'major') return;
      doc.setDrawColor('#282828');
      doc.setLineWidth(0.25);
      for (const offset of [0.8, 1.55]) {
        doc.line(cell.x + 3, cell.y + cell.height - offset, cell.x + cell.width - 3, cell.y + cell.height - offset);
      }
    },
  });

  const notices = (report.notices || []).map((notice) => typeof notice === 'string'
    ? notice : `${notice.label}: ${formatValue(notice.amount)}`);
  if (notices.length) {
    y = (doc.lastAutoTable?.finalY || y) + 6;
    if (y + notices.length * 5 > height - 20) {
      doc.addPage();
      paintPage();
      y = 15;
    }
    for (const notice of notices) y = text(notice, margin, y, 9);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    const footerY = height - 9;
    if (layout === 'statement') rule(footerY - 5);
    if (options.preview) {
      doc.setFont(style.font, 'italic');
      doc.setFontSize(10);
      doc.setTextColor('#171717');
      doc.text('Illustrative figures', margin, footerY);
    }
    if (options.showPageNumbers !== false) text(`Page ${page} of ${pages}`, right, footerY, 10, false, 'right');
  }
  return doc;
}
