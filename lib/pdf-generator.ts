import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  applyBrandingToCompanyInfo,
  applyBrandedFooters,
  drawBrandedSignature,
  getBrandingAccentRgb,
  type PdfBranding,
} from './pdf-branding';


export interface DocumentItem {
  name: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  taxRate?: number;
  lineTotal: number;
  description?: string;
}

export interface CompanyInfo {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  logo?: string;
}

export interface RecipientInfo {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  /** Heading above the party block (defaults to "Bill To:") */
  label?: string;
  taxId?: string;
}

export interface DocumentReference {
  label: string;
  value: string;
}

export interface DocumentMetadata {
  documentNumber: string;
  documentDate: string;
  dueDate?: string;
  expectedDate?: string;
  documentType: 'Invoice' | 'Purchase Order' | 'Receipt' | 'Quotation' | 'Sales Order' | 'Goods Receiving Note';
  /** Overrides the large title printed top-right (e.g. "Purchase Invoice") */
  documentTitle?: string;
  /** Extra label/value pairs printed under the party block (PO no., GRN no., terms…) */
  references?: DocumentReference[];
}

export interface DocumentTotals {
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  grandTotal: number;
  shipping?: number;
  otherCharges?: number;
  roundOff?: number;
  paid?: number;
  balance?: number;
}

export interface PDFGeneratorData {
  company: CompanyInfo;
  recipient: RecipientInfo;
  metadata: DocumentMetadata;
  items: DocumentItem[];
  totals: DocumentTotals;
  notes?: string;
  termsConditions?: string;
  currency?: string;
  branding?: PdfBranding;
}


class PDFGenerator {
  private doc: jsPDF;
  private pageWidth: number;
  private pageHeight: number;
  private margin: number;
  private contentWidth: number;
  private yPosition: number;
  private currency: string;
  private accentRgb: [number, number, number];
  private branding?: PdfBranding;

  constructor(branding?: PdfBranding) {
    this.doc = new jsPDF();
    this.pageWidth = this.doc.internal.pageSize.getWidth();
    this.pageHeight = this.doc.internal.pageSize.getHeight();
    this.margin = 15;
    this.contentWidth = this.pageWidth - (this.margin * 2);
    this.yPosition = this.margin;
    this.currency = 'PKR';
    this.branding = branding;
    this.accentRgb = branding
      ? getBrandingAccentRgb(branding)
      : [1, 69, 130];
  }

  private formatCurrency(amount: number | undefined | null): string {
    if (amount === undefined || amount === null) return `${this.currency} 0.00`;
    return `${this.currency} ${amount.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  private formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private addHeader(data: PDFGeneratorData): void {
    const [ar, ag, ab] = this.accentRgb;
    const logoSrc = data.branding?.logoDataUrl || data.company.logo;
    const logoW = data.branding?.logoDrawW || 28;
    const logoH = data.branding?.logoDrawH || 22;

    // Company Logo — fitted size from branding (aspect ratio preserved)
    if (logoSrc) {
      const formats: Array<'PNG' | 'JPEG' | 'WEBP'> = ['PNG', 'JPEG', 'WEBP'];
      let placed = false;
      for (const fmt of formats) {
        try {
          this.doc.addImage(logoSrc, fmt, this.margin, this.yPosition, logoW, logoH);
          this.yPosition += logoH + 4;
          placed = true;
          break;
        } catch {
          /* try next */
        }
      }
      if (!placed) {
        console.error('Failed to add company logo');
      }
    }

    // Company Name
    this.doc.setFontSize(20);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setTextColor(ar, ag, ab);
    this.doc.text(data.company.name, this.margin, this.yPosition);

    // Company Details
    this.yPosition += 8;
    this.doc.setFontSize(9);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setTextColor(80);
    if (data.company.address) {
      const lines = this.doc.splitTextToSize(data.company.address, this.contentWidth * 0.55);
      this.doc.text(lines, this.margin, this.yPosition);
      this.yPosition += lines.length * 4 + 1;
    }
    if (data.company.phone) {
      this.doc.text(`Phone: ${data.company.phone}`, this.margin, this.yPosition);
      this.yPosition += 5;
    }
    if (data.company.email) {
      this.doc.text(`Email: ${data.company.email}`, this.margin, this.yPosition);
      this.yPosition += 5;
    }

    const title = (data.metadata.documentTitle || data.metadata.documentType).toUpperCase();
    this.doc.setFontSize(title.length > 12 ? 18 : 24);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setTextColor(ar, ag, ab);
    this.doc.text(title, this.pageWidth - this.margin, this.yPosition - 15, { align: 'right' });

    // Document Number and Date
    this.yPosition += 10;
    this.doc.setFontSize(10);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setTextColor(0);
    this.doc.text(`${data.metadata.documentType} No: ${data.metadata.documentNumber}`, this.pageWidth - this.margin, this.yPosition, { align: 'right' });
    this.yPosition += 6;
    this.doc.text(`${data.metadata.documentType} Date: ${this.formatDate(data.metadata.documentDate)}`, this.pageWidth - this.margin, this.yPosition, { align: 'right' });
    
    if (data.metadata.dueDate) {
      this.yPosition += 6;
      this.doc.text(`Due Date: ${this.formatDate(data.metadata.dueDate)}`, this.pageWidth - this.margin, this.yPosition, { align: 'right' });
    }
    if (data.metadata.expectedDate) {
      this.yPosition += 6;
      this.doc.text(`Expected: ${this.formatDate(data.metadata.expectedDate)}`, this.pageWidth - this.margin, this.yPosition, { align: 'right' });
    }

    this.yPosition += 15;
    this.doc.setDrawColor(ar, ag, ab);
    this.doc.setLineWidth(0.8);
    this.doc.line(this.margin, this.yPosition, this.pageWidth - this.margin, this.yPosition);
    this.yPosition += 10;
  }

  private addRecipient(data: PDFGeneratorData): void {
    const recipientLabel = data.recipient.label || 'Bill To:';
    
    this.doc.setFontSize(12);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setTextColor(0);
    this.doc.text(recipientLabel, this.margin, this.yPosition);

    this.yPosition += 7;
    this.doc.setFontSize(10);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setTextColor(80);
    this.doc.text(data.recipient.name, this.margin, this.yPosition);
    this.yPosition += 5;
    if (data.recipient.address) {
      const addressLines = this.doc.splitTextToSize(data.recipient.address, this.contentWidth * 0.55);
      this.doc.text(addressLines, this.margin, this.yPosition);
      this.yPosition += addressLines.length * 5;
    }
    if (data.recipient.taxId) {
      this.doc.text(`Tax / GST No: ${data.recipient.taxId}`, this.margin, this.yPosition);
      this.yPosition += 5;
    }
    if (data.recipient.phone) {
      this.doc.text(`Phone: ${data.recipient.phone}`, this.margin, this.yPosition);
      this.yPosition += 5;
    }
    if (data.recipient.email) {
      this.doc.text(`Email: ${data.recipient.email}`, this.margin, this.yPosition);
      this.yPosition += 5;
    }
    this.addReferences(data);
  }

  private addReferences(data: PDFGeneratorData): void {
    const refs = (data.metadata.references || []).filter((r) => r.value);
    if (!refs.length) return;

    this.yPosition += 4;
    const [ar, ag, ab] = this.accentRgb;
    const colWidth = this.contentWidth / 2;
    const rowHeight = 6;
    const rows = Math.ceil(refs.length / 2);
    const boxHeight = rows * rowHeight + 4;

    this.doc.setDrawColor(ar, ag, ab);
    this.doc.setLineWidth(0.3);
    this.doc.rect(this.margin, this.yPosition, this.contentWidth, boxHeight);

    this.doc.setFontSize(9);
    refs.forEach((ref, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = this.margin + 3 + col * colWidth;
      const y = this.yPosition + 6 + row * rowHeight - 1;
      this.doc.setFont('helvetica', 'bold');
      this.doc.setTextColor(60);
      const label = `${ref.label}: `;
      this.doc.text(label, x, y);
      this.doc.setFont('helvetica', 'normal');
      this.doc.setTextColor(0);
      const labelWidth = this.doc.getTextWidth(label);
      const valueLines = this.doc.splitTextToSize(ref.value, colWidth - labelWidth - 6);
      this.doc.text(valueLines[0] || '', x + labelWidth, y);
    });
    this.yPosition += boxHeight;
  }

  private addItemsTable(data: PDFGeneratorData): void {
    this.yPosition += 10;

    const tableData = data.items.map(item => [
      item.name || '',
      item.sku || '-',
      (item.quantity !== undefined && item.quantity !== null) ? item.quantity.toString() : '0',
      this.formatCurrency(item.unitPrice || 0),
      `${item.discount || 0}%`,
      `${item.taxRate || 0}%`,
      this.formatCurrency(item.lineTotal || 0)
    ]);

    autoTable(this.doc, {
      startY: this.yPosition,
      head: [['Item Name', 'SKU', 'Qty', 'Unit Price', 'Discount %', 'Tax %', 'Line Total']],
      body: tableData,
      theme: 'grid',
      styles: {
        fontSize: 9,
        cellPadding: 5,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.1
      },
      headStyles: {
        fillColor: this.accentRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 25, halign: 'center' },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 30, halign: 'right' },
        4: { cellWidth: 25, halign: 'center' },
        5: { cellWidth: 25, halign: 'center' },
        6: { cellWidth: 35, halign: 'right' }
      },
      margin: { left: this.margin, right: this.margin }
    });

    this.yPosition = (this.doc as any).lastAutoTable.finalY + 15;
  }

  private addTotals(data: PDFGeneratorData): void {
    const summaryX = this.pageWidth - this.margin - 80;
    const summaryY = this.yPosition;

    const totals = data.totals;
    const extraRows: Array<{ label: string; value: string }> = [];
    if (Number(totals.shipping) > 0) {
      extraRows.push({ label: 'Shipping:', value: this.formatCurrency(totals.shipping) });
    }
    if (Number(totals.otherCharges) > 0) {
      extraRows.push({ label: 'Other Charges:', value: this.formatCurrency(totals.otherCharges) });
    }
    if (Number(totals.roundOff) !== 0 && totals.roundOff != null) {
      const r = Number(totals.roundOff);
      extraRows.push({
        label: 'Round Off:',
        value: `${r > 0 ? '+' : '-'}${this.formatCurrency(Math.abs(r))}`,
      });
    }
    const hasPayment = totals.paid != null && totals.balance != null;
    const boxHeight = 50 + extraRows.length * 8 + (hasPayment ? 18 : 0);

    // keep the box on the page
    if (summaryY + boxHeight > this.pageHeight - 25) {
      this.doc.addPage();
      this.yPosition = this.margin;
    }
    const boxY = this.yPosition;

    this.doc.setDrawColor(0);
    this.doc.setLineWidth(0.5);
    this.doc.rect(summaryX, boxY, 80, boxHeight);

    let summaryYPos = boxY + 10;
    this.doc.setFontSize(10);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setTextColor(0);
    this.doc.text('Subtotal:', summaryX + 5, summaryYPos);
    this.doc.text(this.formatCurrency(totals.subtotal), summaryX + 75, summaryYPos, { align: 'right' });

    summaryYPos += 8;
    this.doc.text('Discount:', summaryX + 5, summaryYPos);
    this.doc.setTextColor(200, 0, 0);
    this.doc.text(`-${this.formatCurrency(totals.totalDiscount)}`, summaryX + 75, summaryYPos, { align: 'right' });
    this.doc.setTextColor(0);

    summaryYPos += 8;
    this.doc.text('Tax:', summaryX + 5, summaryYPos);
    this.doc.text(this.formatCurrency(totals.totalTax), summaryX + 75, summaryYPos, { align: 'right' });

    for (const row of extraRows) {
      summaryYPos += 8;
      this.doc.text(row.label, summaryX + 5, summaryYPos);
      this.doc.text(row.value, summaryX + 75, summaryYPos, { align: 'right' });
    }

    summaryYPos += 6;
    this.doc.setDrawColor(0);
    this.doc.line(summaryX + 5, summaryYPos, summaryX + 75, summaryYPos);

    summaryYPos += 9;
    this.doc.setFontSize(12);
    this.doc.setFont('helvetica', 'bold');
    this.doc.text('Grand Total:', summaryX + 5, summaryYPos);
    this.doc.text(this.formatCurrency(totals.grandTotal), summaryX + 75, summaryYPos, { align: 'right' });

    if (hasPayment) {
      this.doc.setFontSize(10);
      this.doc.setFont('helvetica', 'normal');
      summaryYPos += 9;
      this.doc.text('Paid:', summaryX + 5, summaryYPos);
      this.doc.setTextColor(0, 120, 0);
      this.doc.text(this.formatCurrency(totals.paid), summaryX + 75, summaryYPos, { align: 'right' });
      this.doc.setTextColor(0);
      summaryYPos += 8;
      this.doc.setFont('helvetica', 'bold');
      this.doc.text('Balance Due:', summaryX + 5, summaryYPos);
      this.doc.text(this.formatCurrency(totals.balance), summaryX + 75, summaryYPos, { align: 'right' });
    }

    this.yPosition = boxY + boxHeight + 10;
  }

  private addNotesAndTerms(data: PDFGeneratorData): void {
    if (data.notes || data.termsConditions) {
      this.yPosition += 10;

      if (data.notes) {
        this.doc.setFontSize(11);
        this.doc.setFont('helvetica', 'bold');
        this.doc.text('Notes:', this.margin, this.yPosition);
        this.yPosition += 6;
        this.doc.setFontSize(9);
        this.doc.setFont('helvetica', 'normal');
        this.doc.setTextColor(80);
        const noteLines = this.doc.splitTextToSize(data.notes, this.contentWidth);
        this.doc.text(noteLines, this.margin, this.yPosition);
        this.yPosition += (noteLines.length * 5) + 10;
      }

      if (data.termsConditions) {
        this.doc.setFontSize(11);
        this.doc.setFont('helvetica', 'bold');
        this.doc.setTextColor(0);
        this.doc.text('Terms & Conditions:', this.margin, this.yPosition);
        this.yPosition += 6;
        this.doc.setFontSize(9);
        this.doc.setFont('helvetica', 'normal');
        this.doc.setTextColor(80);
        const termsLines = this.doc.splitTextToSize(data.termsConditions, this.contentWidth);
        this.doc.text(termsLines, this.margin, this.yPosition);
        this.yPosition += (termsLines.length * 5) + 10;
      }
    }
  }

  private addFooter(data: PDFGeneratorData): void {
    if (this.branding) {
      this.yPosition = drawBrandedSignature(
        this.doc,
        this.branding,
        this.yPosition,
        this.margin
      );
      applyBrandedFooters(this.doc, this.branding, this.margin);
      return;
    }

    this.yPosition = this.pageHeight - 20;
    this.doc.setFontSize(8);
    this.doc.setFont('helvetica', 'normal');
    this.doc.setTextColor(128);
    this.doc.text(
      `This is a computer-generated ${data.metadata.documentType.toLowerCase()}. No signature required.`,
      this.pageWidth / 2,
      this.yPosition,
      { align: 'center' }
    );
  }

  public generate(data: PDFGeneratorData): jsPDF {
    this.currency = data.currency || 'PKR';
    if (data.branding) {
      this.branding = data.branding;
      this.accentRgb = getBrandingAccentRgb(data.branding);
    }
    
    this.addHeader(data);
    this.addRecipient(data);
    this.addItemsTable(data);
    this.addTotals(data);
    this.addNotesAndTerms(data);
    this.addFooter(data);

    return this.doc;
  }

  public generateBlob(data: PDFGeneratorData): Blob {
    const doc = this.generate(data);
    return doc.output('blob');
  }

  public save(data: PDFGeneratorData, filename?: string): void {
    const doc = this.generate(data);
    const defaultFilename = `${data.metadata.documentType.replace(/\s+/g, '_')}_${data.metadata.documentNumber}.pdf`;
    doc.save(filename || defaultFilename);
  }
}

async function withBranding(data: PDFGeneratorData): Promise<PDFGeneratorData> {
  const { branding, company } = await applyBrandingToCompanyInfo(data.company);
  return {
    ...data,
    company: {
      ...data.company,
      name: company.name || data.company.name,
      address: company.address || data.company.address,
      logo: company.logo || data.company.logo,
    },
    branding,
  };
}


export const generatePDF = (data: PDFGeneratorData): jsPDF => {
  const generator = new PDFGenerator(data.branding);
  return generator.generate(data);
};

export const generatePDFBlob = (data: PDFGeneratorData): Blob => {
  const generator = new PDFGenerator(data.branding);
  return generator.generateBlob(data);
};

export const savePDF = (data: PDFGeneratorData, filename?: string): void => {
  const generator = new PDFGenerator(data.branding);
  generator.save(data, filename);
};

export const generatePDFAsync = async (data: PDFGeneratorData): Promise<jsPDF> => {
  const branded = await withBranding(data);
  return generatePDF(branded);
};

export const generatePDFBlobAsync = async (data: PDFGeneratorData): Promise<Blob> => {
  const branded = await withBranding(data);
  return generatePDFBlob(branded);
};

export const savePDFAsync = async (data: PDFGeneratorData, filename?: string): Promise<void> => {
  const branded = await withBranding(data);
  savePDF(branded, filename);
};


/** Supplier address from document snapshot + nested supplier record. */
export function resolveSupplierPrintAddress(doc: any): string {
  const supplier = doc?.supplier || {};
  const candidates = [
    doc?.supplierAddress,
    supplier?.address,
    [supplier?.city, supplier?.country].filter(Boolean).join(', '),
    [doc?.supplierCity, doc?.supplierCountry].filter(Boolean).join(', '),
  ];
  for (const candidate of candidates) {
    const formatted = formatPartyAddress(candidate);
    if (formatted) return formatted;
  }
  return '';
}

export const createPurchaseOrderPDFData = (
  orderData: any,
  companyInfo: CompanyInfo
): PDFGeneratorData => ({
  company: companyInfo,
  recipient: {
    name: orderData.supplierName || orderData.supplier?.name || 'Supplier',
    address: resolveSupplierPrintAddress(orderData),
    phone: orderData.supplierPhone || orderData.supplier?.phone,
    email: orderData.supplierEmail || orderData.supplier?.email,
  },
  metadata: {
    documentNumber: orderData.orderNumber,
    documentDate: orderData.orderDate,
    expectedDate: orderData.expectedDeliveryDate,
    documentType: 'Purchase Order',
  },
  items: (orderData.items || []).map((item: any) => ({
    name: item.productName || item.product?.name || 'Item',
    sku: item.sku || item.product?.sku,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discount: item.discount,
    taxRate: item.taxRate,
    lineTotal: item.lineTotal,
  })),
  totals: {
    subtotal: orderData.subtotal || 0,
    totalDiscount: orderData.totalDiscount || 0,
    totalTax: orderData.totalTax || 0,
    grandTotal: orderData.grandTotal || 0,
  },
  notes: sanitizeInvoiceNotes(orderData.notes),
  termsConditions: orderData.termsConditions,
  currency: 'PKR',
});

export const createSalesOrderPDFData = (
  orderData: any,
  companyInfo: CompanyInfo
): PDFGeneratorData => ({
  company: companyInfo,
  recipient: {
    name: orderData.customerName || orderData.customer?.name || 'Customer',
    address: resolveCustomerPrintAddress(orderData),
    phone: orderData.customerPhone || orderData.customer?.phone,
    email: orderData.customerEmail || orderData.customer?.email,
  },
  metadata: {
    documentNumber: orderData.orderNumber,
    documentDate: orderData.orderDate,
    expectedDate: orderData.expectedDeliveryDate || orderData.deliveryDate,
    documentType: 'Sales Order',
  },
  items: (orderData.items || []).map((item: any) => ({
    name: item.productName || item.product?.name || 'Item',
    sku: item.sku || item.product?.sku,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discount: item.discount,
    taxRate: item.taxRate,
    lineTotal:
      item.lineTotal ??
      item.totalPrice ??
      (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
  })),
  totals: {
    subtotal: orderData.subtotal || 0,
    totalDiscount: orderData.totalDiscount ?? orderData.discountTotal ?? 0,
    totalTax: orderData.totalTax ?? orderData.taxTotal ?? 0,
    grandTotal: orderData.grandTotal ?? orderData.totalAmount ?? 0,
  },
  notes: sanitizeInvoiceNotes(
    orderData.customerNotes || orderData.orderNotes || orderData.notes
  ),
  termsConditions: orderData.termsConditions,
  currency: 'PKR',
});

export function formatPartyAddress(value: any): string {
  if (!value) return '';
  if (typeof value === 'string') {
    // Avoid printing "[object Object]" when a stringified object slipped in
    const trimmed = value.trim();
    if (!trimmed || trimmed === '[object Object]') return '';
    return trimmed;
  }
  if (typeof value !== 'object') return String(value);

  const street = [
    value.street,
    value.addressLine1,
    value.addressLine2,
    value.line1,
    value.line2,
    typeof value.address === 'string' ? value.address : '',
  ]
    .map((part) => (part == null ? '' : String(part).trim()))
    .filter(Boolean);

  const locality = [
    value.city,
    value.state,
    value.postalCode || value.zip,
    value.country,
  ]
    .map((part) => (part == null ? '' : String(part).trim()))
    .filter(Boolean);

  // Empty snapshot like { country: "Pakistan", street: "" } is not a real address
  if (street.length === 0 && locality.filter((p) => p.toLowerCase() !== 'pakistan').length === 0) {
    return '';
  }

  return [...street, ...locality]
    .filter((part, i, arr) => arr.indexOf(part) === i)
    .join(', ');
}

/** First usable address from nested customer details, then document snapshots. */
export function resolveCustomerPrintAddress(invoice: any): string {
  const customer = invoice?.customer || invoice?.salesOrder?.customer || {};
  const candidates = [
    // Customer master first — order/invoice snapshots are often empty placeholders
    customer?.billingAddress,
    customer?.shippingAddress,
    customer?.address,
    invoice?.customerAddress,
    invoice?.billingAddress,
    invoice?.shippingAddress,
    invoice?.salesOrder?.billingAddress,
    invoice?.salesOrder?.shippingAddress,
    [customer?.city, customer?.country].filter(Boolean).join(', '),
  ];
  for (const candidate of candidates) {
    const formatted = formatPartyAddress(candidate);
    if (formatted) return formatted;
  }
  return '';
}

/** Strip internal link metadata stored in invoice notes (not for customer print). */
export function sanitizeInvoiceNotes(value: any): string {
  if (!value) return '';
  const text = typeof value === 'string' ? value : String(value);
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !line.startsWith('__LINKED_ORDERS__:') &&
        !line.startsWith('__LINKED_DELIVERIES__:') &&
        !line.startsWith('__LINKED_')
    )
    .join('\n')
    .trim();
}

function formatPdfDate(value: any): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const createInvoicePDFData = (
  invoiceData: any,
  companyInfo: CompanyInfo
): PDFGeneratorData => {
  const isPurchase =
    !invoiceData.customerName &&
    !invoiceData.customerId &&
    Boolean(invoiceData.supplierName || invoiceData.supplierId);

  const supplierAddress = formatPartyAddress(
    invoiceData.supplierAddress || invoiceData.supplier?.address
  );

  const purchaseReferences: DocumentReference[] = isPurchase
    ? [
        { label: 'Supplier Inv. No', value: invoiceData.supplierInvoiceNo },
        { label: 'Supplier Inv. Date', value: formatPdfDate(invoiceData.supplierInvoiceDate) },
        { label: 'PO No', value: invoiceData.purchaseOrderNumber },
        { label: 'GRN No', value: invoiceData.grnNumber },
        { label: 'Reference', value: invoiceData.referenceNo },
        { label: 'Payment Terms', value: invoiceData.paymentTerms },
        { label: 'Shipping', value: invoiceData.shippingMethod },
        { label: 'Delivery Terms', value: invoiceData.deliveryTerms },
        { label: 'Deliver To', value: invoiceData.deliveryAddress },
        { label: 'Status', value: invoiceData.invoiceStatus },
      ].filter((r): r is DocumentReference => Boolean(r.value))
    : [];

  const baseTotals: DocumentTotals = {
    subtotal: invoiceData.subtotal || 0,
    totalDiscount: invoiceData.totalDiscount ?? invoiceData.discountTotal ?? 0,
    totalTax: invoiceData.totalTax ?? invoiceData.taxTotal ?? 0,
    grandTotal: invoiceData.grandTotal || 0,
  };

  return {
    company: companyInfo,
    recipient: isPurchase
      ? {
          label: 'Supplier:',
          name: invoiceData.supplierName || invoiceData.supplier?.name || '—',
          address: supplierAddress,
          taxId:
            invoiceData.supplierTaxNumber ||
            invoiceData.supplier?.gstNumber ||
            invoiceData.supplier?.taxId ||
            undefined,
          phone: invoiceData.supplierPhone || invoiceData.supplier?.phone,
          email: invoiceData.supplierEmail || invoiceData.supplier?.email,
        }
      : {
          name: invoiceData.customerName || invoiceData.supplierName || invoiceData.customer?.name || invoiceData.supplier?.name || '—',
          address:
            resolveCustomerPrintAddress(invoiceData) ||
            formatPartyAddress(
              invoiceData.supplierAddress || invoiceData.supplier?.address
            ),
          phone: invoiceData.customerPhone || invoiceData.supplierPhone || invoiceData.customer?.phone || invoiceData.supplier?.phone,
          email: invoiceData.customerEmail || invoiceData.supplierEmail || invoiceData.customer?.email || invoiceData.supplier?.email,
        },
    metadata: {
      documentNumber: invoiceData.invoiceNumber,
      documentDate: invoiceData.invoiceDate,
      dueDate: invoiceData.dueDate,
      documentType: 'Invoice',
      ...(isPurchase ? { documentTitle: 'Purchase Invoice', references: purchaseReferences } : {}),
    },
    items: (invoiceData.items || []).map((item: any) => ({
      name: item.productName || item.product?.name || 'Item',
      sku: item.sku || item.product?.sku,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
      taxRate: item.taxRate,
      lineTotal: item.lineTotal,
    })),
    totals: isPurchase
      ? {
          ...baseTotals,
          shipping: Number(invoiceData.shippingCharges) || 0,
          otherCharges: Number(invoiceData.otherCharges) || 0,
          roundOff: Number(invoiceData.roundOff) || 0,
          paid: Number(invoiceData.paidAmount) || 0,
          balance: Number(invoiceData.outstanding) || 0,
        }
      : baseTotals,
    notes: sanitizeInvoiceNotes(invoiceData.notes),
    termsConditions: invoiceData.termsConditions,
    currency: 'PKR',
  };
};

export const createQuotationPDFData = (
  quotationData: any,
  companyInfo: CompanyInfo
): PDFGeneratorData => ({
  company: companyInfo,
  recipient: {
    name: quotationData.customerName || 'Customer',
    address: formatPartyAddress(quotationData.customerAddress || quotationData.billingAddress),
    phone: quotationData.customerPhone,
    email: quotationData.customerEmail,
  },
  metadata: {
    documentNumber: quotationData.quotationNumber,
    documentDate: quotationData.quotationDate,
    dueDate: quotationData.validUntil,
    documentType: 'Quotation',
  },
  items: (quotationData.items || []).map((item: any) => ({
    name: item.productName,
    sku: item.sku,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discount: item.discount,
    taxRate: item.taxRate,
    lineTotal: item.lineTotal,
  })),
  totals: {
    subtotal: quotationData.subtotal || 0,
    totalDiscount: quotationData.totalDiscount ?? 0,
    totalTax: quotationData.totalTax ?? 0,
    grandTotal: quotationData.grandTotal || 0,
  },
  notes: quotationData.notes,
  termsConditions: quotationData.termsConditions,
  currency: 'PKR',
});

export const createGoodsReceivingPDFData = (
  grnData: any,
  companyInfo: CompanyInfo
): PDFGeneratorData => ({
  company: companyInfo,
  recipient: {
    name: grnData.supplierName || grnData.supplier?.name || 'Supplier',
    address: resolveSupplierPrintAddress(grnData),
    phone: grnData.supplierPhone || grnData.supplier?.phone,
    email: grnData.supplierEmail || grnData.supplier?.email,
  },
  metadata: {
    documentNumber: grnData.grnNumber,
    documentDate: grnData.receivingDate,
    documentType: 'Goods Receiving Note',
  },
  items: (grnData.items || []).map((item: any) => ({
    name: item.productName || item.product?.name || 'Item',
    sku: item.sku || item.product?.sku,
    quantity: item.receivingQuantity,
    unitPrice: 0,
    discount: 0,
    taxRate: 0,
    lineTotal: 0,
    description: `Ordered: ${item.orderedQuantity} | Received: ${item.receivingQuantity} | Remaining: ${item.remainingQuantity}`,
  })),
  totals: {
    subtotal: 0,
    totalDiscount: 0,
    totalTax: 0,
    grandTotal: 0,
  },
  notes: sanitizeInvoiceNotes(grnData.notes),
  termsConditions: '',
  currency: 'PKR',
});
