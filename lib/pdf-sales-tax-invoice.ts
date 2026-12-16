/**
 * Pakistan FBR-style Sales Tax Invoice PDF.
 * Used when PDF report settings layout = "sales_tax".
 */
import jsPDF from 'jspdf';
import autoTable, { type Table, type UserOptions } from 'jspdf-autotable';
import QRCode from 'qrcode';
import { applyBrandingToCompanyInfo } from './pdf-branding';
import {
  formatPartyAddress,
  resolveCustomerPrintAddress,
  sanitizeInvoiceNotes,
} from './pdf-generator';
import {
  FBR_LOGO_PATH,
  ensurePdfReportSettings,
  type PdfReportSettings,
} from './pdf-report-settings';
import { drawFittedLogo } from './pdf-logo';

export type SalesTaxInvoiceParty = {
  name: string;
  address?: string;
  phone?: string;
  strn?: string;
  ntn?: string;
};

export type SalesTaxInvoiceLine = {
  description: string;
  hsCode?: string;
  qty: number;
  price: number;
  /** Line discount percent (0–100) */
  discountPct: number;
  value: number;
  ratePct: number;
  taxAmount: number;
  furtherTax: number;
  invoiceAmount: number;
};

export type SalesTaxInvoiceInput = {
  /** Shown as main heading, e.g. SALES TAX INVOICE / SALES ORDER / DELIVERY NOTE */
  documentTitle?: string;
  /** Label before the document number, e.g. Invoice No / Order No / Delivery No */
  documentNumberLabel?: string;
  invoiceNumber: string;
  invoiceDate: string | Date;
  statusLabel?: string;
  supplier: SalesTaxInvoiceParty;
  billTo: SalesTaxInvoiceParty;
  items: SalesTaxInvoiceLine[];
  /** Document-level totals (for print summary) */
  subtotal?: number;
  discountTotal?: number;
  taxTotal?: number;
  shippingCharges?: number;
  otherCharges?: number;
  roundOff?: number;
  grandTotal?: number;
  comments?: string;
  /** Shown under the document number, e.g. Job Card No. */
  headerLines?: Array<[string, string]>;
  fbrInvoiceNumber?: string;
  fbrEnabled?: boolean;
  logo?: string;
  signature?: string;
  generatedAt?: Date;
  purchase?: {
    companyParty?: 'supplier' | 'buyer';
    leftPartyLabel?: string;
    buyerLabel: string;
    references: string[][];
    /** Shown under the document number, e.g. PO No / GRN No. */
    headerLines?: Array<[string, string]>;
    table: Pick<UserOptions, 'head' | 'body' | 'columnStyles'>;
    summary: string[][];
    showLogo: boolean;
    showSignature: boolean;
    showPageNumbers: boolean;
    footerText: string;
  };
};

function money(n: number) {
  const v = Number.isFinite(n) ? n : 0;
  return v.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDateShort(value: string | Date) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value || '—');
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const yy = String(d.getFullYear()).slice(-2);
  return `${day}-${mon}-${yy}`;
}

function formatGenerated(value: Date) {
  const day = String(value.getDate()).padStart(2, '0');
  const mon = value.toLocaleString('en-US', { month: 'short' });
  const year = value.getFullYear();
  const hh = String(value.getHours()).padStart(2, '0');
  const mm = String(value.getMinutes()).padStart(2, '0');
  return `${day}-${mon}-${year} ${hh}:${mm}`;
}

function partyField(label: string, value?: string) {
  return `${label}: ${value && String(value).trim() ? value : '—'}`;
}

function resolveLogoSrc(raw?: string) {
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:')) {
    return raw;
  }
  if (raw.startsWith('/')) return raw;
  return raw;
}

export async function loadImageDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function partyLines(doc: jsPDF, party: SalesTaxInvoiceParty, width: number): string[] {
  return [
    partyField('Name', party.name),
    partyField('Address', party.address),
    partyField('Telephone No', party.phone),
    partyField('STRN', party.strn),
    partyField('NTN', party.ntn),
  ].flatMap((line) => doc.splitTextToSize(line, width) as string[]);
}

function drawPartyBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  party: SalesTaxInvoiceParty
) {
  doc.setDrawColor(0);
  doc.setLineWidth(0.4);
  doc.rect(x, y, w, h);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(title, x + 3, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  let ty = y + 12;
  const lines = [
    partyField('Name', party.name),
    partyField('Address', party.address),
    partyField('Telephone No', party.phone),
    partyField('STRN', party.strn),
    partyField('NTN', party.ntn),
  ];
  for (const line of lines) {
    const wrapped = doc.splitTextToSize(line, w - 6);
    doc.text(wrapped, x + 3, ty);
    ty += wrapped.length * 4 + 1.5;
  }
}

function drawFbrBadgeFallback(doc: jsPDF, x: number, y: number) {
  doc.setFillColor(20, 90, 50);
  doc.roundedRect(x, y, 42, 18, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('FBR', x + 21, y + 7, { align: 'center' });
  doc.setFontSize(4.5);
  doc.text('DIGITAL INVOICING', x + 21, y + 11.5, { align: 'center' });
  doc.text('SYSTEM', x + 21, y + 15, { align: 'center' });
  doc.setTextColor(0, 0, 0);
}

export async function generateSalesTaxInvoicePdf(input: SalesTaxInvoiceInput): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as jsPDF & {
    lastAutoTable?: Table;
  };
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentW = pageW - margin * 2;
  let y = margin;

  const logoSrc = resolveLogoSrc(input.logo);
  const logoData = logoSrc ? await loadImageDataUrl(logoSrc) : null;
  const signatureData = input.signature ? await loadImageDataUrl(resolveLogoSrc(input.signature)) : null;
  const purchase = input.purchase;
  const fbrEnabled = !purchase && input.fbrEnabled === true;

  // ── Header: logo + company (left) — logo keeps natural aspect ratio ──
  const headerTop = y;
  const logoMaxW = 32;
  const logoMaxH = 22;
  let logoSlotW = logoMaxW;
  if (logoData) {
    const drawn = await drawFittedLogo(doc, logoData, margin, y, logoMaxW, logoMaxH, 'left');
    logoSlotW = drawn.w > 0 ? Math.max(drawn.w, 20) : logoMaxW;
  } else if (!purchase || purchase.showLogo) {
    doc.setDrawColor(180);
    doc.setLineWidth(0.3);
    doc.rect(margin, y, logoMaxW, logoMaxH);
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text('LOGO', margin + logoMaxW / 2, y + logoMaxH / 2 + 1, { align: 'center' });
    doc.setTextColor(0);
  }

  const companyX = purchase && !purchase.showLogo ? margin : margin + logoSlotW + 4;
  const company = purchase && purchase.companyParty !== 'supplier' ? input.billTo : input.supplier;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  const companyNames = purchase
    ? doc.splitTextToSize(company.name || 'Company', pageW - margin - companyX)
    : [company.name || 'Company'];
  doc.text(companyNames, companyX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  let companyY = y + 11 + (companyNames.length - 1) * 4.5;
  if (company.address) {
    const addr = doc.splitTextToSize(company.address, 120);
    doc.text(addr, companyX, companyY);
    companyY += addr.length * 3.6;
  }
  if (company.phone) {
    doc.text(`Tel: ${company.phone}`, companyX, companyY);
    companyY += 4;
  }

  // Extra space between company Tel/header and document title (SO / Invoice / DN)
  y = Math.max(headerTop + 28, companyY + 10);

  // ── Title block LEFT ──
  const title = (input.documentTitle || 'SALES TAX INVOICE').toUpperCase();
  const numberLabel = input.documentNumberLabel || 'Invoice No';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, margin, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Date: ${formatDateShort(input.invoiceDate)}`, margin, y);
  y += 5;
  doc.text(`${numberLabel}: ${input.invoiceNumber}`, margin, y);
  y += 5;
  for (const [label, value] of [...(input.headerLines || []), ...(purchase?.headerLines || [])]) {
    if (!label || !value) continue;
    const lines = doc.splitTextToSize(`${label}: ${value}`, contentW);
    doc.text(lines, margin, y);
    y += lines.length * 5;
  }
  y += 3;

  // ── SUPPLIER | BILL TO ──
  const half = contentW / 2;
  doc.setFontSize(8);
  const partyH = purchase
    ? Math.max(42, 15 + Math.max(
        partyLines(doc, input.supplier, half - 6).length,
        partyLines(doc, input.billTo, half - 6).length
      ) * 5.5)
    : 42;
  drawPartyBox(doc, margin, y, half, partyH, purchase?.leftPartyLabel || 'SUPPLIER', input.supplier);
  drawPartyBox(doc, margin + half, y, half, partyH, purchase?.buyerLabel || 'BILL TO', input.billTo);
  y += partyH + 6;

  const tableMargin = { left: margin, right: margin, ...(purchase ? { bottom: 20 } : {}) };
  const drawPurchaseDetails = (body: string[][], width = contentW, rightAlign = false) => {
    autoTable(doc, {
      startY: y,
      body,
      theme: 'grid',
      tableWidth: width,
      margin: { ...tableMargin, left: pageW - margin - width },
      styles: { fontSize: 8, textColor: 0, lineColor: 0, lineWidth: 0.25 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: rightAlign ? 36 : 40 },
        1: { halign: rightAlign ? 'right' : 'left' },
      },
    });
    y = (doc.lastAutoTable?.finalY || y) + 6;
  };
  if (purchase?.references.length) drawPurchaseDetails(purchase.references);

  // ── Items table ──
  const rows = input.items.map((item, i) => [
    String(i + 1),
    item.description || '—',
    item.hsCode || '—',
    String(item.qty ?? 0),
    money(item.price),
    `${Number(item.discountPct || 0)}%`,
    money(item.value),
    `${Number(item.ratePct || 0)}%`,
    money(item.taxAmount),
    money(item.furtherTax),
    money(item.invoiceAmount),
  ]);

  const totals = input.items.reduce(
    (acc, item) => {
      const qty = Number(item.qty) || 0;
      const price = Number(item.price) || 0;
      const discPct = Number(item.discountPct) || 0;
      acc.gross += qty * price;
      acc.discount += (qty * price * discPct) / 100;
      acc.value += Number(item.value) || 0;
      acc.tax += Number(item.taxAmount) || 0;
      acc.further += Number(item.furtherTax) || 0;
      acc.invoice += Number(item.invoiceAmount) || 0;
      return acc;
    },
    { gross: 0, discount: 0, value: 0, tax: 0, further: 0, invoice: 0 }
  );
  const discountTotal = Number(input.discountTotal);
  const shownDiscount = Number.isFinite(discountTotal) && discountTotal > 0
    ? discountTotal
    : totals.discount;

  autoTable(doc, {
    startY: y,
    head: [['#', 'Description', 'HS Code', 'Qty', 'Price', 'Disc %', 'Value', 'Rate %', 'Tax Amount', 'Further Tax', 'Invoice Amount']],
    body: rows,
    foot: purchase ? [] : [[
      { content: 'Total', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
      { content: money(totals.value), styles: { fontStyle: 'bold', halign: 'right' } },
      '',
      { content: money(totals.tax), styles: { fontStyle: 'bold', halign: 'right' } },
      { content: money(totals.further), styles: { fontStyle: 'bold', halign: 'right' } },
      { content: money(totals.invoice), styles: { fontStyle: 'bold', halign: 'right' } },
    ]],
    theme: 'grid',
    styles: {
      fontSize: 6.5,
      cellPadding: 1.4,
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      textColor: [0, 0, 0],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [245, 245, 245],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 32, halign: 'left' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 11, halign: 'center' },
      4: { cellWidth: 16, halign: 'right' },
      5: { cellWidth: 12, halign: 'center' },
      6: { cellWidth: 18, halign: 'right' },
      7: { cellWidth: 12, halign: 'center' },
      8: { cellWidth: 18, halign: 'right' },
      9: { cellWidth: 18, halign: 'right' },
      10: { cellWidth: 20, halign: 'right' },
    },
    margin: tableMargin,
    ...purchase?.table,
  });

  y = (doc.lastAutoTable?.finalY || y) + 6;
  if (purchase?.summary.length) drawPurchaseDetails(purchase.summary, half, true);

  // Document summary (discount / charges) when present
  if (!purchase) {
    const summaryRows: string[][] = [];
    const subtotal = Number(input.subtotal);
    if (Number.isFinite(subtotal) && subtotal > 0) {
      summaryRows.push(['Subtotal', money(subtotal)]);
    } else if (totals.gross > 0) {
      summaryRows.push(['Subtotal', money(totals.gross)]);
    }
    if (shownDiscount > 0) {
      summaryRows.push(['Discount', `-${money(shownDiscount)}`]);
    }
    const taxTotal = Number(input.taxTotal);
    if (Number.isFinite(taxTotal) && taxTotal > 0) {
      summaryRows.push(['Tax', money(taxTotal)]);
    } else if (totals.tax > 0) {
      summaryRows.push(['Tax', money(totals.tax)]);
    }
    const shipping = Number(input.shippingCharges) || 0;
    const other = Number(input.otherCharges) || 0;
    const roundOff = Number(input.roundOff) || 0;
    if (shipping > 0) summaryRows.push(['Shipping', money(shipping)]);
    if (other > 0) summaryRows.push(['Other Charges', money(other)]);
    if (roundOff !== 0) {
      summaryRows.push([
        'Round Off',
        `${roundOff > 0 ? '+' : '-'}${money(Math.abs(roundOff))}`,
      ]);
    }
    const grand = Number(input.grandTotal);
    if (Number.isFinite(grand) && grand > 0) {
      summaryRows.push(['Grand Total', money(grand)]);
    } else if (totals.invoice > 0) {
      summaryRows.push(['Grand Total', money(totals.invoice)]);
    }
    if (summaryRows.length) drawPurchaseDetails(summaryRows, half, true);
  }

  // ── Signature | Comments ──
  const footBoxH = 28;
  const comments = input.comments || '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const commentsWidth = purchase?.showSignature === false ? contentW : half;
  const longPurchaseComments = purchase && doc.splitTextToSize(comments, commentsWidth - 6).length > 5;
  if (y + footBoxH + (purchase ? 20 : 40) > pageH - margin) {
    doc.addPage();
    y = margin;
  }
  doc.setDrawColor(0);
  doc.setLineWidth(0.4);
  const showSignature = purchase?.showSignature !== false;
  const commentsX = showSignature ? margin + half : margin;
  if (showSignature) doc.rect(margin, y, half, footBoxH);
  doc.rect(commentsX, y, commentsWidth, footBoxH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  if (showSignature) doc.text('Signature', margin + 3, y + 6);
  doc.text('COMMENTS', commentsX + 3, y + 6);

  if (signatureData) {
    try {
      doc.addImage(signatureData, 'PNG', margin + 8, y + 8, 40, 14);
    } catch {
      /* ignore */
    }
  } else if (showSignature) {
    doc.setDrawColor(160);
    doc.line(margin + 8, y + 20, margin + half - 8, y + 20);
  }

  if (comments && !longPurchaseComments) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const commentLines = doc.splitTextToSize(comments, commentsWidth - 6);
    doc.text(commentLines, commentsX + 3, y + 12);
  }

  y += footBoxH + 8;
  if (longPurchaseComments) drawPurchaseDetails([['Comments', comments]]);

  if (fbrEnabled) y = await drawSalesFbrFooter(doc, input, y);


  if (purchase) {
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(80);
      doc.text(purchase.footerText, margin, pageH - 8, { maxWidth: contentW - 28 });
      if (purchase.showPageNumbers) {
        doc.text(`Page ${page} of ${pages}`, pageW - margin, pageH - 8, { align: 'right' });
      }
    }
    return doc;
  }

  doc.setFontSize(7);
  doc.setTextColor(80);
  doc.text(
    `Generated: ${formatGenerated(input.generatedAt || new Date())}`,
    pageW - margin,
    Math.max(y, pageH - 8),
    { align: 'right' }
  );
  doc.setTextColor(0);

  return doc;
}

export async function drawSalesFbrFooter(
  doc: jsPDF,
  input: Pick<SalesTaxInvoiceInput, 'invoiceNumber' | 'invoiceDate' | 'fbrInvoiceNumber'>,
  y: number
) {
  const pageW = doc.internal.pageSize.getWidth();
  const fbrLogoData = await loadImageDataUrl(FBR_LOGO_PATH);
  const fbrNo =
    (input.fbrInvoiceNumber && String(input.fbrInvoiceNumber).trim()) ||
    `${String(input.invoiceNumber || 'INV').replace(/\W/g, '').toUpperCase().padEnd(8, '0').slice(0, 8)}${Date.now().toString().slice(-10)}XXXXXXXXXXXXXXXXXXXXXXXX`.slice(0, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`FBR Invoice Number ${fbrNo}`, pageW / 2, y, { align: 'center' });
  y += 4;

  const qrPayload = `FBR:${fbrNo}|INV:${input.invoiceNumber}|DATE:${formatDateShort(input.invoiceDate)}`;
  let qrDataUrl: string | null = null;
  try {
    qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 0,
      width: 120,
      errorCorrectionLevel: 'M',
    });
  } catch {
    qrDataUrl = null;
  }

  const badgeX = pageW / 2 - 36;
  if (fbrLogoData) {
    try {
      doc.addImage(fbrLogoData, 'PNG', badgeX, y, 42, 18);
    } catch {
      drawFbrBadgeFallback(doc, badgeX, y);
    }
  } else {
    drawFbrBadgeFallback(doc, badgeX, y);
  }

  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', pageW / 2 + 10, y - 1, 20, 20);
    } catch {
      doc.rect(pageW / 2 + 10, y - 1, 20, 20);
    }
  } else {
    doc.rect(pageW / 2 + 10, y - 1, 20, 20);
  }
  return y + 24;
}

function pickTaxId(...values: Array<string | null | undefined>) {
  for (const v of values) {
    if (v && String(v).trim()) return String(v).trim();
  }
  return '';
}

async function resolveSettings(): Promise<PdfReportSettings | null> {
  try {
    return await ensurePdfReportSettings();
  } catch {
    return null;
  }
}

type CompanyTaxInfo = {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  logo?: string;
  taxId?: string;
  strn?: string;
  ntn?: string;
};

type SalesTaxExtras = {
  signature?: string;
  fbrEnabled?: boolean;
  fbrTestingNumber?: string;
  documentTitle?: string;
  documentNumberLabel?: string;
};

function mapLineItems(rawItems: any[]): SalesTaxInvoiceLine[] {
  return (rawItems || []).map((item: any) => {
    const qty = Number(
      item.quantity ?? item.qty ?? item.deliveredQuantity ?? item.receivingQuantity ?? 0
    );
    const price = Number(item.unitPrice ?? item.price ?? 0);
    const discountPct = Number(item.discount ?? item.discountPercent ?? item.discountPct ?? 0);
    const gross = qty * price;
    const value = Number(
      item.taxableAmount ??
        item.subtotal ??
        (Number.isFinite(Number(item.totalPrice)) && !item.taxAmount
          ? Number(item.totalPrice)
          : gross * (1 - discountPct / 100))
    );
    const ratePct = Number(item.taxRate ?? item.taxPercent ?? 0);
    const taxAmount = Number(item.taxAmount ?? (value * ratePct) / 100);
    const furtherTax = Number(item.furtherTax ?? item.furtherTaxAmount ?? 0);
    const invoiceAmount = Number(
      item.lineTotal ?? item.invoiceAmount ?? value + taxAmount + furtherTax
    );
    return {
      description: item.productName || item.name || item.description || 'Item',
      hsCode: item.hsCode || item.product?.hsCode || '',
      qty,
      price,
      discountPct,
      value,
      ratePct,
      taxAmount,
      furtherTax,
      invoiceAmount,
    };
  });
}

function firstNonEmpty(...values: Array<string | null | undefined>) {
  for (const v of values) {
    if (v && String(v).trim()) return String(v).trim();
  }
  return '';
}

function partyFromDoc(doc: any, company: CompanyTaxInfo) {
  const customer = doc.customer || doc.salesOrder?.customer || {};
  const companyNtn = pickTaxId(company.ntn, company.taxId);
  const companyStrn = pickTaxId(company.strn, company.taxId);
  // Prefer live customer master over empty order/invoice snapshots
  const customerNtn = pickTaxId(
    customer.taxId,
    customer.ntn,
    doc.customerTaxId,
    doc.salesOrder?.customerTaxId
  );
  const customerStrn = pickTaxId(
    customer.strn,
    customer.gstNumber,
    doc.customerStrn,
    customer.taxId
  );

  return {
    supplier: {
      name: company.name || 'Company',
      address: formatPartyAddress(company.address) || company.address || '',
      phone: company.phone || '',
      strn: companyStrn,
      ntn: companyNtn,
    } as SalesTaxInvoiceParty,
    billTo: {
      name: firstNonEmpty(doc.customerName, customer.name, 'Customer'),
      address: resolveCustomerPrintAddress({ ...doc, customer }),
      phone: firstNonEmpty(
        customer.phone,
        doc.customerPhone,
        doc.salesOrder?.customerPhone
      ),
      strn: customerStrn,
      ntn: customerNtn,
    } as SalesTaxInvoiceParty,
  };
}

function jobCardHeaderLines(invoice: { jobCardNumber?: string; jobCardNumbers?: string | string[] }) {
  const raw = invoice.jobCardNumber || invoice.jobCardNumbers;
  const number = Array.isArray(raw) ? raw.filter(Boolean).join(', ') : String(raw || '').trim();
  return number ? [['Job Card No', number] as [string, string]] : [];
}

/** Build Sales Tax Invoice input from a sales invoice API payload + company info. */
export function buildSalesTaxInvoiceInput(
  invoice: any,
  company: CompanyTaxInfo,
  extras?: SalesTaxExtras
): SalesTaxInvoiceInput {
  const { supplier, billTo } = partyFromDoc(invoice, company);
  const fbrEnabled = extras?.fbrEnabled === true;
  const fbrInvoiceNumber =
    invoice.fbrInvoiceNumber ||
    invoice.fbrNumber ||
    extras?.fbrTestingNumber ||
    undefined;

  return {
    documentTitle: extras?.documentTitle || 'SALES TAX INVOICE',
    documentNumberLabel: extras?.documentNumberLabel || 'Invoice No',
    invoiceNumber: String(invoice.invoiceNumber || invoice.number || '—'),
    invoiceDate: invoice.invoiceDate || invoice.date || new Date(),
    supplier,
    billTo,
    items: mapLineItems(invoice.items || []),
    subtotal: Number(invoice.subtotal) || 0,
    discountTotal: Number(invoice.discountTotal ?? invoice.totalDiscount) || 0,
    taxTotal: Number(invoice.taxTotal ?? invoice.totalTax) || 0,
    shippingCharges: Number(invoice.shippingCharges) || 0,
    otherCharges: Number(invoice.otherCharges) || 0,
    roundOff: Number(invoice.roundOff) || 0,
    grandTotal: Number(invoice.grandTotal) || 0,
    comments: sanitizeInvoiceNotes(invoice.notes || invoice.comments || ''),
    headerLines: jobCardHeaderLines(invoice),
    fbrInvoiceNumber: fbrEnabled ? fbrInvoiceNumber : undefined,
    fbrEnabled,
    logo: company.logo,
    signature: extras?.signature,
    generatedAt: new Date(),
  };
}

/** Same layout for Sales Order. */
export function buildSalesTaxOrderInput(
  order: any,
  company: CompanyTaxInfo,
  extras?: SalesTaxExtras
): SalesTaxInvoiceInput {
  const { supplier, billTo } = partyFromDoc(order, company);
  const fbrEnabled = extras?.fbrEnabled === true;
  return {
    documentTitle: extras?.documentTitle || 'SALES ORDER',
    documentNumberLabel: extras?.documentNumberLabel || 'Order No',
    invoiceNumber: String(order.orderNumber || order.number || '—'),
    invoiceDate: order.orderDate || order.date || new Date(),
    supplier,
    billTo,
    items: mapLineItems(order.items || []),
    subtotal: Number(order.subtotal) || 0,
    discountTotal: Number(order.discountTotal ?? order.totalDiscount) || 0,
    taxTotal: Number(order.taxTotal ?? order.totalTax) || 0,
    grandTotal: Number(order.grandTotal) || 0,
    comments: sanitizeInvoiceNotes(
      order.customerNotes || order.orderNotes || order.notes || ''
    ),
    fbrInvoiceNumber: fbrEnabled ? extras?.fbrTestingNumber || undefined : undefined,
    fbrEnabled,
    logo: company.logo,
    signature: extras?.signature,
    generatedAt: new Date(),
  };
}

/** Same layout for Sales Delivery. */
export function buildSalesTaxDeliveryInput(
  delivery: any,
  company: CompanyTaxInfo,
  extras?: SalesTaxExtras
): SalesTaxInvoiceInput {
  const order = delivery.salesOrder || {};
  const merged = {
    ...delivery,
    customer: delivery.customer || order.customer,
    billingAddress: delivery.billingAddress || order.billingAddress,
    shippingAddress: delivery.shippingAddress || order.shippingAddress,
    customerTaxId: delivery.customerTaxId || order.customerTaxId,
  };
  const { supplier, billTo } = partyFromDoc(merged, company);

  // Prefer order line prices when delivery lines have no price
  const orderItemsByProduct = new Map<string, { unitPrice?: number; discount?: number; taxRate?: number; productName?: string; hsCode?: string }>(
    (order.items || []).map((oi: any) => [String(oi.productId || oi.id), oi])
  );
  const rawItems = (delivery.items || []).map((item: any) => {
    const linked =
      orderItemsByProduct.get(String(item.productId || '')) ||
      orderItemsByProduct.get(String(item.orderItemId || '')) ||
      {};
    return {
      ...item,
      quantity: item.deliveredQuantity ?? item.quantity ?? item.qty,
      unitPrice: item.unitPrice ?? linked.unitPrice ?? 0,
      discount: item.discount ?? linked.discount ?? 0,
      taxRate: item.taxRate ?? linked.taxRate ?? 0,
      taxAmount: item.taxAmount,
      productName: item.productName || linked.productName || item.product?.name,
      hsCode: item.hsCode || item.product?.hsCode || linked.hsCode,
    };
  });

  const fbrEnabled = extras?.fbrEnabled === true;
  return {
    documentTitle: extras?.documentTitle || 'DELIVERY NOTE',
    documentNumberLabel: extras?.documentNumberLabel || 'Delivery No',
    invoiceNumber: String(delivery.deliveryNumber || delivery.number || '—'),
    invoiceDate: delivery.deliveryDate || delivery.date || new Date(),
    supplier,
    billTo,
    items: mapLineItems(rawItems),
    comments: sanitizeInvoiceNotes(delivery.notes || delivery.comments || ''),
    fbrInvoiceNumber: fbrEnabled ? extras?.fbrTestingNumber || undefined : undefined,
    fbrEnabled,
    logo: company.logo,
    signature: extras?.signature,
    generatedAt: new Date(),
  };
}

export async function prepareSalesTaxInput(
  builder: (
    doc: any,
    company: CompanyTaxInfo,
    extras?: SalesTaxExtras
  ) => SalesTaxInvoiceInput,
  docData: any,
  companyInfo?: any,
  extrasOverride?: SalesTaxExtras
) {
  const { branding, company } = await applyBrandingToCompanyInfo(companyInfo || {});
  const settings = await resolveSettings();
  const input = builder(
    docData,
    buildCompanyFromSettings(companyInfo, settings, company),
    {
      signature: branding.showSignature
        ? branding.signatureDataUrl || branding.signature
        : undefined,
      fbrEnabled: settings?.fbrEnabled === true,
      fbrTestingNumber: settings?.fbrTestingNumber || '',
      ...extrasOverride,
    }
  );
  return { input, branding };
}

async function prepareSalesTaxDoc(...args: Parameters<typeof prepareSalesTaxInput>) {
  const { input } = await prepareSalesTaxInput(...args);
  return generateSalesTaxInvoicePdf(input);
}

function buildCompanyFromSettings(
  companyInfo: any,
  settings: PdfReportSettings | null,
  brandingCompany: { name?: string; address?: string; phone?: string; logo?: string }
) {
  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();
  const profile = (() => {
    try {
      return JSON.parse(localStorage.getItem('userProfile') || '{}');
    } catch {
      return {};
    }
  })();
  const source = profile?.organizationName ? profile : user;
  const bd = source?.businessDetails || {};
  const activeCompany = (() => {
    try {
      return JSON.parse(localStorage.getItem('activeCompany') || '{}');
    } catch {
      return {};
    }
  })();

  const fallbackTax =
    activeCompany?.taxRegistrationNumber ||
    bd?.taxRegistrationNumber ||
    bd?.taxId ||
    companyInfo?.taxId ||
    '';

  return {
    name: brandingCompany.name || companyInfo?.name,
    address: brandingCompany.address || companyInfo?.address,
    phone:
      settings?.companyPhone ||
      brandingCompany.phone ||
      companyInfo?.phone ||
      source?.contactNo ||
      source?.phone ||
      '',
    logo: brandingCompany.logo || companyInfo?.logo,
    strn: settings?.strn || fallbackTax,
    ntn: settings?.ntn || fallbackTax,
  };
}

export async function downloadSalesTaxInvoicePDF(
  invoice: any,
  companyInfo?: any,
  filename?: string
): Promise<void> {
  const doc = await prepareSalesTaxDoc(buildSalesTaxInvoiceInput, invoice, companyInfo);
  const number = invoice.invoiceNumber || 'invoice';
  doc.save(filename || `Sales_Tax_Invoice_${number}.pdf`);
}

export async function generateSalesTaxInvoicePDFBlob(
  invoice: any,
  companyInfo?: any
): Promise<Blob> {
  const doc = await prepareSalesTaxDoc(buildSalesTaxInvoiceInput, invoice, companyInfo);
  return doc.output('blob');
}

export async function downloadSalesTaxOrderPDF(
  order: any,
  companyInfo?: any,
  filename?: string
): Promise<void> {
  const doc = await prepareSalesTaxDoc(buildSalesTaxOrderInput, order, companyInfo);
  const number = order.orderNumber || 'order';
  doc.save(filename || `Sales_Order_${number}.pdf`);
}

export async function generateSalesTaxOrderPDFBlob(
  order: any,
  companyInfo?: any
): Promise<Blob> {
  const doc = await prepareSalesTaxDoc(buildSalesTaxOrderInput, order, companyInfo);
  return doc.output('blob');
}

export async function downloadSalesTaxDeliveryPDF(
  delivery: any,
  companyInfo?: any,
  filename?: string
): Promise<void> {
  const doc = await prepareSalesTaxDoc(buildSalesTaxDeliveryInput, delivery, companyInfo);
  const number = delivery.deliveryNumber || 'delivery';
  doc.save(filename || `Delivery_Note_${number}.pdf`);
}

export async function generateSalesTaxDeliveryPDFBlob(
  delivery: any,
  companyInfo?: any
): Promise<Blob> {
  const doc = await prepareSalesTaxDoc(buildSalesTaxDeliveryInput, delivery, companyInfo);
  return doc.output('blob');
}
