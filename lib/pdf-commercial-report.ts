import jsPDF from 'jspdf';
import autoTable, { type Table, type UserOptions } from 'jspdf-autotable';
import { drawFittedLogo } from './pdf-logo';
import { drawSalesFbrFooter, loadImageDataUrl, type SalesTaxInvoiceInput } from './pdf-sales-tax-invoice';
import type { ReportLayoutStyle } from './print-layout-options';

type Pair = [label: string, value: string];

export type CommercialBlock =
  | { kind: 'refs'; rows: string[][] }
  | { kind: 'pair'; leftTitle: string; left: Pair[]; rightTitle: string; right: Pair[] }
  | { kind: 'table'; title: string; columns: string[]; rows: string[][] }
  | { kind: 'split'; leftTitle: string; left: string[]; rightTitle: string; right: string[] }
  | { kind: 'signatures'; labels: string[]; notes: string[] };

export type CommercialReportLayoutInput = {
  title: string;
  number: Pair;
  date: Pair;
  status?: string;
  company: string;
  companyAddress?: string;
  supplier?: string;
  supplierDetails?: string;
  shipTo?: Pair;
  billTo?: string;
  metadata: Pair[];
  /** Linked document numbers shown under the title, e.g. PO No / GRN No. */
  links?: Pair[];
  terms: Pair[];
  schedule?: Pair;
  table: Pick<UserOptions, 'head' | 'body' | 'columnStyles'>;
  totals: string[][];
  totalLabel: string;
  totalValue: string;
  noteLabel: string;
  notes: string;
  logo?: string;
  signature?: string;
  showSignature: boolean;
  showPageNumbers: boolean;
  footerText: string;
  department?: string;
  partyLabel?: string;
  fbr?: Pick<SalesTaxInvoiceInput, 'invoiceNumber' | 'invoiceDate' | 'fbrInvoiceNumber'>;
  /** Extra sections drawn in the sales layout, instead of the single item table. */
  blocks?: CommercialBlock[];
};

export async function generateCommercialReportLayout(
  layout: ReportLayoutStyle,
  input: CommercialReportLayoutInput
) {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' }) as jsPDF & { lastAutoTable?: Table };
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 7.5;
  const right = width - margin;
  const inner = width - margin * 2;
  const blue = layout === 'confirmation';
  const grid = layout === 'grid';
  const ink = blue ? '#102f55' : '#181818';
  const rule = blue ? '#14538b' : '#454545';
  const shade = blue ? '#cddfee' : '#d5d5d5';
  const gapSize = grid && input.fbr ? 5 : 8;
  const padding = grid && input.fbr ? 2.1 : 2.7;
  let y = 12;
  let paintedPage = 0;

  function paintPage() {
    const page = doc.getCurrentPageInfo().pageNumber;
    if (page <= paintedPage) return;
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, width, height, 'F');
    paintedPage = page;
  }
  paintPage();

  function text(value: string, x: number, at: number, size: number, bold = false, maxWidth = inner, align: 'left' | 'right' | 'center' = 'left') {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(bold ? ink : '#181818');
    const lines = doc.splitTextToSize(value, maxWidth) as string[];
    doc.text(lines, x, at, { align });
    return at + Math.max(1, lines.length) * size * 0.42;
  }

  function drawLinks() {
    const links = (input.links || []).filter(([, value]) => value);
    if (!links.length) return;
    const lineText = links.map(([label, value]) => `${label}: ${value}`).join('    ');
    // Match the Vendor heading, which sits inside the table's left padding,
    // and keep the baseline clear of the header rule.
    const textInset = grid ? 2.5 : 2;
    y = text(lineText, margin + textInset, y + 6, 10, true) + 2;
  }

  function line(at = y, weight = 0.25) {
    doc.setDrawColor(rule);
    doc.setLineWidth(weight);
    doc.line(margin, at, right, at);
  }

  const boxed = {
    fontSize: 10, textColor: '#181818', lineColor: rule, lineWidth: 0.2,
    cellPadding: { top: padding, bottom: padding, left: 2.5, right: 2.5 }, valign: 'middle' as const,
  };

  function table(options: UserOptions, gap = gapSize) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, top: 15, bottom: 18 },
      theme: grid ? 'grid' : 'plain',
      styles: {
        fontSize: 10, textColor: '#181818', lineColor: rule, lineWidth: grid ? 0.22 : 0,
        cellPadding: { top: padding, bottom: padding, left: 2.5, right: 2.5 }, valign: 'middle',
      },
      headStyles: { fillColor: shade, textColor: ink, fontStyle: 'bold' },
      willDrawPage: paintPage,
      ...options,
    });
    y = (doc.lastAutoTable?.finalY ?? y) + gap;
  }

  function sideBySide(
    left: { head: UserOptions['head']; body: UserOptions['body']; columnStyles?: UserOptions['columnStyles'] },
    right: { head: UserOptions['head']; body: UserOptions['body']; columnStyles?: UserOptions['columnStyles'] },
  ) {
    const gap = 4;
    const col = (inner - gap) / 2;
    const start = y;
    const paint = {
      startY: start,
      theme: (grid ? 'grid' : 'plain') as 'grid' | 'plain',
      styles: boxed,
      headStyles: { fillColor: shade, textColor: ink, fontStyle: 'bold' as const },
      willDrawPage: paintPage,
      pageBreak: 'avoid' as const,
    };
    autoTable(doc, { ...paint, margin: { left: margin, right: margin }, tableWidth: col, ...left });
    const leftEnd = doc.lastAutoTable?.finalY ?? start;
    autoTable(doc, {
      ...paint,
      margin: { left: margin + col + gap, right: margin },
      tableWidth: col,
      ...right,
    });
    y = Math.max(leftEnd, doc.lastAutoTable?.finalY ?? start) + 5;
  }

  function drawBlocks(blocks: CommercialBlock[]) {
    for (const block of blocks) {
      if (block.kind === 'refs') {
        table({
          body: block.rows,
          styles: boxed,
          columnStyles: { 0: { fontStyle: 'bold', cellWidth: 34 }, 2: { fontStyle: 'bold', cellWidth: 36 } },
          pageBreak: 'avoid',
        }, 5);
      } else if (block.kind === 'pair') {
        const rows = (pairs: Pair[]) => pairs.map(([label, value]) => [label, value || '—']);
        sideBySide(
          {
            head: [[{ content: block.leftTitle, colSpan: 2 }]],
            body: rows(block.left),
            columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32 } },
          },
          {
            head: [[{ content: block.rightTitle, colSpan: 2 }]],
            body: rows(block.right),
            columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32 }, 1: { halign: 'right' } },
          },
        );
      } else if (block.kind === 'table') {
        table({
          head: [
            [{ content: block.title, colSpan: block.columns.length, styles: { halign: 'left' } }],
            block.columns,
          ],
          body: block.rows.length ? block.rows : [[{ content: '—', colSpan: block.columns.length }]],
          styles: boxed,
          showHead: 'firstPage',
          columnStyles: Object.fromEntries(block.columns.flatMap((heading, index) =>
            /qty|time|no\.|rate|amount|damage|total|cost/i.test(heading) ? [[index, { halign: 'right' as const }]] : [])),
        }, 5);
      } else if (block.kind === 'split') {
        const pad = Math.max(0, block.left.length - block.right.length);
        sideBySide(
          { head: [[block.leftTitle]], body: block.left.map((line) => [line]) },
          { head: [[block.rightTitle]], body: [...block.right.map((line) => [line]), ...Array.from({ length: pad }, () => [' '])] },
        );
      } else if (block.kind === 'signatures') {
        table({
          head: [block.labels],
          body: [block.notes.map((note) => note || ' ')],
          showHead: 'firstPage',
          pageBreak: 'avoid',
          styles: { ...boxed, minCellHeight: 16, valign: 'bottom', fontSize: 9 },
          headStyles: { halign: 'center', fillColor: shade, textColor: ink, fontStyle: 'bold' },
          bodyStyles: { halign: 'left', valign: 'bottom' },
          margin: { left: margin, right: margin, top: 12, bottom: 14 },
        }, 4);
      }
    }
  }

  function tiles(pairs: Pair[], gap = gapSize, centered = false) {
    if (!pairs.length) return;
    table({
      head: [pairs.map(([label]) => label)],
      body: [pairs.map(([, value]) => value || '-')],
      pageBreak: 'avoid',
      showHead: 'firstPage',
      headStyles: {
        fillColor: grid ? shade : false, textColor: ink, fontStyle: 'bold',
        halign: centered ? 'center' : 'left', fontSize: 11,
      },
      bodyStyles: { halign: centered ? 'center' : 'left', fontStyle: centered ? 'bold' : 'normal', valign: 'top' },
      columnStyles: Object.fromEntries(pairs.map((_, index) => [index, { cellWidth: inner / pairs.length }])),
    }, gap);
  }

  const [logo, signature] = await Promise.all([
    loadImageDataUrl(input.logo || ''),
    loadImageDataUrl(input.signature || ''),
  ]);
  const company = [input.company, input.companyAddress].filter(Boolean).join('\n');
  const supplier = [input.supplier, input.supplierDetails].filter(Boolean).join('\n');
  const addresses: Pair[] = input.shipTo ? [input.shipTo, [blue ? 'Invoice address' : 'Bill-to Address', input.billTo || company]] : [];
  const meta = input.metadata.filter(([, value]) => value);
  const supplierId = meta.find(([label]) => label === 'Supplier ID')?.[1];
  const gridMeta = meta.filter(([label]) => !['Supplier ID', 'Status'].includes(label));
  const combineGridTerms = Boolean(input.fbr && input.terms.length + gridMeta.length <= 3);
  const custom = Boolean(input.blocks?.length);

  if (grid) {
    const brandBottom = text(input.company, margin, y + 2, 17, true, logo ? inner - 33 : inner);
    if (logo) await drawFittedLogo(doc, logo, right - 29, y - 5, 29, 12, 'right');
    y = Math.max(brandBottom + 7, 25);
    y = text(input.title, width / 2, y + 4, 25, true, inner, 'center') + 6;
    if (!custom) {
      const overview: Pair[] = [input.number, input.date, [input.totalLabel, input.totalValue]];
      tiles(overview.filter(([, value]) => value), 8, true);
    }
    drawLinks();
    if (!custom && supplier) {
      const procurementParty = [company, input.status].filter(Boolean).join('\n');
      const supplierParty = [supplier, supplierId ? `Supplier ID: ${supplierId}` : ''].filter(Boolean).join('\n');
      tiles([[input.department || 'Procurement', procurementParty], [input.partyLabel || 'Supplier', supplierParty]], addresses.length ? 0 : 7);
      tiles(addresses);
    }
    if (!custom && combineGridTerms) tiles([...input.terms, ...gridMeta]);
    else if (!custom) {
      tiles(input.terms);
      if (gridMeta.length) tiles(gridMeta.slice(0, 3));
    }
  } else {
    if (blue) {
      const brandX = logo ? margin + 26 : margin;
      if (logo) await drawFittedLogo(doc, logo, margin, y - 2, 22, 13);
      const nameEnd = text(input.company, brandX, y + 4, 22, true, width / 2 - brandX - 3);
      const brandEnd = input.companyAddress
        ? text(input.companyAddress, brandX, nameEnd, 11, false, width / 2 - brandX - 3) : nameEnd;
      const titleEnd = text(input.title, right, y + 4, 23, true, inner / 2, 'right');
      y = Math.max(brandEnd, input.status ? text(input.status, right, titleEnd, 15, false, inner / 2, 'right') : titleEnd) + 4;
      line(y, 0.7);
      drawLinks();
    } else {
      // Letterhead: logo and company details on the left, name and department
      // on the right, sharing one vertical band so neither side sits low.
      const nameSize = 20;
      const detailSize = 11;
      const deptSize = 12;
      const half = inner / 2 - 2;
      const nameBaseline = y + 6;
      text(input.company, right, nameBaseline, nameSize, true, half, 'right');
      const deptBaseline = nameBaseline + 7.2;
      const departmentEnd = text(input.department || 'Procurement', right, deptBaseline, deptSize, false, half, 'right');
      const bandTop = nameBaseline - 6.2;
      const bandHeight = Math.max(14, departmentEnd - bandTop - 1);
      const brand = company.replaceAll('\n', ' | ');
      const logoBox = Math.min(16, bandHeight);
      const textX = logo ? margin + logoBox + 2.5 : margin;
      const textWidth = Math.max(40, half - (logo ? logoBox + 4 : 0));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(detailSize);
      const brandLines = doc.splitTextToSize(brand, textWidth) as string[];
      const lineStep = detailSize * 0.45;
      const brandHeight = Math.max(1, brandLines.length) * lineStep;
      let cursor = bandTop + Math.max(detailSize * 0.32, (bandHeight - brandHeight) / 2 + detailSize * 0.28);
      if (logo) await drawFittedLogo(doc, logo, margin, bandTop, logoBox, bandHeight);
      for (const line of brandLines) {
        text(line, textX, cursor, detailSize, false, textWidth);
        cursor += lineStep;
      }
      y = Math.max(departmentEnd, cursor) + 2;
      line();
      y = text([input.title, input.number[1]].filter(Boolean).join(' '), margin, y + 11, 25, true) + 3;
      line(y, 0.45);
      drawLinks();
    }
    if (!custom) {
    y += 6;
    const details = [
      ...(blue ? [input.number] : []), input.date, ...meta, ...(!blue ? input.terms : []),
    ].filter(([, value]) => value);
    if (supplier) {
      const body = details.map(([label, value], index) =>
        index === 0 ? [{ content: supplier, rowSpan: details.length }, label, value] : [label, value]);
      table({
        head: [[input.partyLabel || (blue ? 'Vendor' : 'Supplier'), { content: '', colSpan: 2 }]],
        body: body.length ? body : [[supplier, '', '']],
        headStyles: { fillColor: false, fontSize: 12, fontStyle: 'bold', textColor: ink },
        styles: { fontSize: 10.5, cellPadding: { top: 1.2, bottom: 1.2, left: 2, right: 2 }, valign: 'top', textColor: '#181818' },
        columnStyles: { 0: { cellWidth: inner / 2 }, 1: { fontStyle: 'bold', cellWidth: 43 } },
        pageBreak: 'avoid',
      }, 9);
    } else if (details.length) {
      tiles(details);
    }
    if (addresses.length) {
      if (!blue) line(y - 3);
      tiles(addresses);
    }
    if (blue && input.terms.length) {
      line();
      tiles(input.terms);
      line(y - 5);
    }
    }
  }

  if (custom && input.blocks) {
    y += 4;
    drawBlocks(input.blocks);
  } else if (grid && gridMeta.length > 3) {
    table({ body: gridMeta.slice(3), columnStyles: { 0: { fontStyle: 'bold', cellWidth: 48 } } });
  }
  if (!custom) table({
    ...input.table,
    ...(!grid && !blue ? { bodyStyles: { lineColor: '#b5b5b5', lineWidth: { bottom: 0.2 } } } : {}),
  }, 5);
  if (!custom && grid && input.schedule) {
    table({
      head: [[{ content: 'Delivery Schedule', colSpan: 2 }]],
      body: [[input.schedule[1], input.shipTo?.[1] || '']],
      columnStyles: { 0: { cellWidth: inner / 2 }, 1: { cellWidth: inner / 2 } },
      pageBreak: 'avoid',
      showHead: 'firstPage',
    }, 5);
  }

  if (!custom && !grid) line(y - 2);
  const showNoteBesideTotals = !custom && blue && input.notes.length > 0 && input.notes.length <= 180
    && y + 55 < height - 18;
  let noteEnd = y;
  if (showNoteBesideTotals) {
    noteEnd = text(input.noteLabel, margin, y + 4, 11, true, inner * 0.44);
    noteEnd = text(input.notes, margin, noteEnd + 3, 10, false, inner * 0.44);
  }
  const totalRows = custom ? [] : [...input.totals, [input.totalLabel, input.totalValue]].filter(([, value]) => value);
  if (totalRows.length) table({
    tableWidth: inner * 0.53,
    margin: { left: right - inner * 0.53, right: margin, top: 15, bottom: 18 },
    body: totalRows,
    pageBreak: 'avoid',
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' } },
    didParseCell: ({ row, cell }) => {
      if (row.index === totalRows.length - 1) {
        cell.styles.fontStyle = 'bold';
        cell.styles.fontSize = 11;
        if (blue) cell.styles.fillColor = shade;
      }
    },
  }, 6);

  if (showNoteBesideTotals) y = Math.max(y, noteEnd + 4);
  if (!custom && input.notes && !showNoteBesideTotals) table({
    head: [[input.noteLabel]], body: [[input.notes]], showHead: 'firstPage',
    pageBreak: input.notes.length < 300 ? 'avoid' : 'auto',
    headStyles: { fillColor: false, textColor: ink, fontStyle: 'bold', fontSize: 11 },
  }, 5);

  if (!custom && input.showSignature) {
    if (y + 23 > height - 18) {
      doc.addPage();
      paintPage();
      y = 16;
    }
    text('Authorized Signature', margin, y + 3, 9, true);
    if (signature) await drawFittedLogo(doc, signature, margin, y + 4, 40, 13);
    doc.setDrawColor(rule);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 18, margin + 40, y + 18);
    y += 24;
  }
  if (input.fbr) {
    if (y + 29 > height - 18) {
      doc.addPage();
      paintPage();
      y = 16;
    }
    await drawSalesFbrFooter(doc, input.fbr, y + 2);
  }

  const count = doc.getNumberOfPages();
  for (let page = 1; page <= count; page++) {
    doc.setPage(page);
    line(height - 13, blue ? 0.6 : 0.3);
    text(input.footerText, margin, height - 8.5, 8, true, inner - 34);
    if (input.showPageNumbers) text(`Page ${page} of ${count}`, right, height - 8.5, 8, false, 32, 'right');
  }
  return doc;
}
