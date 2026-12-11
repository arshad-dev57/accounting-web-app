/**
 * Letter-style Sales Quotation PDF — matches SASA-style printed quotation.
 * Settings = letterhead / bank / closing; quotation = meta + terms + lines.
 */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DEFAULT_QUOTATION_SETTINGS,
  ensureQuotationSettings,
  type QuotationSettings,
} from './quotation-settings';
import { drawFittedLogo } from './pdf-logo';

function money(n: number) {
  const v = Number.isFinite(n) ? n : 0;
  return v.toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatLetterDate(value: string | Date | undefined) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const year = d.getFullYear();
  return `${day} ${mon} ${year}`;
}

async function loadImageDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || '') || null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function resolveSettings(
  override?: Partial<QuotationSettings> | null
): Promise<QuotationSettings> {
  // Fresh from API so other browsers get the saved design/logo
  const synced = await ensureQuotationSettings();
  return {
    ...DEFAULT_QUOTATION_SETTINGS,
    ...synced,
    ...(override || {}),
  };
}

function pick(...vals: Array<string | null | undefined>) {
  for (const v of vals) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

/**
 * Draw "Label:" (bold) + value (normal) with a SHARED value column so
 * Note / Validity / Warrantee / Bank / A/C Title all line up.
 */
function drawAlignedRow(
  doc: jsPDF,
  x: number,
  y: number,
  label: string,
  value: string,
  valueX: number,
  valueMaxW: number,
  opts?: { valueBold?: boolean; lineH?: number }
): number {
  const lineH = opts?.lineH ?? 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`${label}:`, x, y);

  const text = String(value ?? '');
  if (!text.trim()) {
    return y + lineH;
  }

  doc.setFont('helvetica', opts?.valueBold ? 'bold' : 'normal');
  doc.setFontSize(10);
  const lines = doc.splitTextToSize(text, valueMaxW);
  doc.text(lines, valueX, y);
  return y + Math.max(lineH, lines.length * lineH);
}

export async function generateQuotationLetterPDFBlob(
  quotation: any,
  settingsOverride?: Partial<QuotationSettings> | null
): Promise<Blob> {
  const settings = await resolveSettings(settingsOverride);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 18;
  let y = 12;

  const ensureSpace = (need: number) => {
    if (y + need > pageH - 14) {
      doc.addPage();
      y = 14;
    }
  };

  // ══════════════════════════════════════════════════════════
  // HEADER — logo | company name, address, phone/email grid
  // ══════════════════════════════════════════════════════════
  const logoSrc = settings.logo || '';
  const logoData = logoSrc ? await loadImageDataUrl(logoSrc) : null;
  const logoMaxW = 32;
  const logoMaxH = 30;
  let logoDrawnH = 0;
  let logoSlotW = 0;
  if (logoData) {
    const drawn = await drawFittedLogo(
      doc,
      logoData,
      marginX,
      y,
      logoMaxW,
      logoMaxH,
      'left'
    );
    logoDrawnH = drawn.h;
    logoSlotW = drawn.w > 0 ? Math.max(drawn.w, 1) : 0;
  }

  const headerLeft = marginX + (logoSlotW > 0 ? logoSlotW + 5 : 0);
  const headerWidth = pageW - marginX - headerLeft;
  const companyName = pick(settings.companyName, quotation.companyName, 'Company Name');

  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(companyName.toUpperCase(), headerLeft, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  let hy = y + 10;
  const addressLines = doc.splitTextToSize(settings.companyAddress || '', headerWidth);
  addressLines.forEach((line: string) => {
    doc.text(line, headerLeft, hy);
    hy += 3.6;
  });

  const leftContacts: string[] = [];
  if (settings.phonePrimary) leftContacts.push(`T: ${settings.phonePrimary}`);
  if (settings.phoneSecondary) leftContacts.push(`T: ${settings.phoneSecondary}`);
  if (settings.phoneTertiary) leftContacts.push(`T: ${settings.phoneTertiary}`);
  if (settings.faxNumber) leftContacts.push(`F: ${settings.faxNumber}`);

  const rightContacts: string[] = [];
  if (settings.emailPrimary) rightContacts.push(`E-mail: ${settings.emailPrimary}`);
  if (settings.emailSecondary) rightContacts.push(`E-mail: ${settings.emailSecondary}`);
  if (settings.website) rightContacts.push(`Web: ${settings.website}`);

  if (leftContacts.length || rightContacts.length) {
    hy += 1.2;
    doc.setFontSize(7.5);
    const leftW = headerWidth * 0.5;
    const rightX = headerLeft + leftW;
    const rows = Math.max(leftContacts.length, rightContacts.length);
    for (let i = 0; i < rows; i++) {
      if (leftContacts[i]) doc.text(leftContacts[i], headerLeft, hy);
      if (rightContacts[i]) doc.text(rightContacts[i], rightX, hy);
      hy += 3.4;
    }
  }

  y = Math.max(y + (logoDrawnH > 0 ? Math.max(logoDrawnH, logoMaxH) + 6 : 0), hy + 7);

  // Shared value column for meta + terms + bank (longest label = "Warrantee" / "A/C Title")
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const valueColX =
    marginX +
    Math.max(
      doc.getTextWidth('Warrantee:'),
      doc.getTextWidth('A/C Title:'),
      doc.getTextWidth('Exclusions:'),
      doc.getTextWidth('Subject:')
    ) +
    3;
  const valueMaxW = pageW - marginX - valueColX;

  // ══════════════════════════════════════════════════════════
  // META — Date, Ref, To, FAO, Subject (always print)
  // ══════════════════════════════════════════════════════════
  const refNo = pick(quotation.referenceNo, quotation.quotationNumber);
  const toName = pick(quotation.customerCompany, quotation.customerName);
  const toDisplay = toName
    ? /^m\/?s\.?/i.test(toName)
      ? toName
      : `M/s. ${toName}`
    : '';
  const subjectText = pick(quotation.subject, 'Quotation');

  y = drawAlignedRow(
    doc,
    marginX,
    y,
    'Date',
    formatLetterDate(quotation.quotationDate),
    valueColX,
    valueMaxW
  );
  y = drawAlignedRow(doc, marginX, y, 'Ref', refNo, valueColX, valueMaxW);
  y = drawAlignedRow(doc, marginX, y, 'To', toDisplay, valueColX, valueMaxW);
  y = drawAlignedRow(
    doc,
    marginX,
    y,
    'FAO',
    pick(quotation.attentionOf),
    valueColX,
    valueMaxW
  );
  y = drawAlignedRow(doc, marginX, y, 'Subject', subjectText, valueColX, valueMaxW, {
    valueBold: true,
  });
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Dear Sir,', marginX, y);
  y += 5.5;

  const opening = pick(
    quotation.openingText,
    settings.openingTextDefault,
    DEFAULT_QUOTATION_SETTINGS.openingTextDefault
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const openingLines = doc.splitTextToSize(opening, pageW - marginX * 2);
  doc.text(openingLines, marginX, y);
  y += openingLines.length * 4.8 + 4;

  // ══════════════════════════════════════════════════════════
  // ITEMS TABLE
  // ══════════════════════════════════════════════════════════
  const items = Array.isArray(quotation.items) ? quotation.items : [];
  const body = items.map((item: any) => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.unitPrice) || 0;
    const amount =
      item.lineTotal != null
        ? Number(item.lineTotal)
        : qty * rate * (1 - (Number(item.discount) || 0) / 100);
    return [
      item.itemTag || '',
      item.description || item.productName || '',
      item.unit || 'Pcs',
      String(qty),
      money(rate),
      money(amount),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Fan Tag', 'Item Description / Type', 'Unit', 'Qty', 'Rate (Rs.)', 'Amount (Rs.)']],
    body: body.length ? body : [['', 'No items', '', '', '', '']],
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 2.2,
      valign: 'top',
      textColor: [0, 0, 0],
      lineColor: [40, 40, 40],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 26, halign: 'left' },
      1: { cellWidth: 74, halign: 'left' },
      2: { cellWidth: 14, halign: 'center' },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 24, halign: 'right' },
      5: { cellWidth: 26, halign: 'right' },
    },
    theme: 'grid',
  });

  y = ((doc as any).lastAutoTable?.finalY || y) + 7;

  const totalAmount =
    Number(quotation.grandTotal) ||
    items.reduce((sum: number, item: any) => {
      if (item.lineTotal != null) return sum + Number(item.lineTotal);
      return sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    }, 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total Amount for Rs ${money(totalAmount)}`, pageW - marginX, y, {
    align: 'right',
  });
  y += 5;

  const gstNote = pick(
    quotation.gstNote,
    settings.gstNote,
    DEFAULT_QUOTATION_SETTINGS.gstNote
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(gstNote, pageW - marginX, y, { align: 'right' });
  y += 9;

  // ══════════════════════════════════════════════════════════
  // TERMS — always print every row; same value column as bank
  // ══════════════════════════════════════════════════════════
  const termRows: Array<[string, string]> = [
    ['Note', pick(quotation.notes)],
    [
      'Validity',
      pick(quotation.validityText, settings.validityDefault),
    ],
    [
      'Delivery',
      pick(quotation.deliveryTerms, settings.deliveryDefault),
    ],
    [
      'Advance',
      pick(quotation.advanceTerms, settings.advanceDefault),
    ],
    [
      'Exclusions',
      pick(quotation.exclusions, settings.exclusionsDefault),
    ],
    [
      'Warrantee',
      pick(quotation.warranty, settings.warrantyDefault),
    ],
  ];

  for (const [label, value] of termRows) {
    const lines = value
      ? doc.splitTextToSize(value, valueMaxW)
      : [''];
    ensureSpace(lines.length * 5 + 4);
    y = drawAlignedRow(doc, marginX, y, label, value, valueColX, valueMaxW);
  }

  y += 5;
  ensureSpace(50);

  // ══════════════════════════════════════════════════════════
  // BANK / GST / NTN — same left edge + same value column
  // ══════════════════════════════════════════════════════════
  const bankRows: Array<[string, string]> = [
    ['Bank', pick(settings.bankName)],
    ['A/C Title', pick(settings.accountTitle)],
    ['A/C#', pick(settings.accountNumber)],
    ['GST #', pick(settings.gstNumber)],
    ['NTN #', pick(settings.ntnNumber)],
  ].filter(([, v]) => v) as Array<[string, string]>;

  for (const [label, value] of bankRows) {
    ensureSpace(6);
    y = drawAlignedRow(doc, marginX, y, label, value, valueColX, valueMaxW);
  }

  y += 6;
  ensureSpace(30);

  // ══════════════════════════════════════════════════════════
  // CLOSING
  // ══════════════════════════════════════════════════════════
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Thanks & Regards,', marginX, y);
  y += 5;
  const closingFor = pick(
    settings.closingFor,
    settings.companyName ? `For ${settings.companyName}` : ''
  );
  if (closingFor) {
    doc.text(closingFor, marginX, y);
    y += 8;
  } else {
    y += 4;
  }

  if (settings.signatoryName) {
    doc.setFont('helvetica', 'bold');
    const titlePart = settings.signatoryTitle
      ? ` (${settings.signatoryTitle})`
      : '';
    doc.text(`${settings.signatoryName}${titlePart}`, marginX, y);
    y += 5;
  }
  if (settings.signatoryCell) {
    doc.setFont('helvetica', 'normal');
    doc.text(`Cell#: ${settings.signatoryCell}`, marginX, y);
  }

  return doc.output('blob');
}

export async function downloadQuotationLetterPDF(
  quotation: any,
  filename?: string,
  settingsOverride?: Partial<QuotationSettings> | null
): Promise<void> {
  const blob = await generateQuotationLetterPDFBlob(quotation, settingsOverride);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download =
    filename ||
    `Quotation_${quotation.quotationNumber || quotation.referenceNo || 'letter'}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function printQuotationLetterPDF(
  quotation: any,
  settingsOverride?: Partial<QuotationSettings> | null
): Promise<void> {
  const blob = await generateQuotationLetterPDFBlob(quotation, settingsOverride);
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    URL.revokeObjectURL(url);
    throw new Error('Popup blocked — allow popups to print quotation');
  }
  const revoke = () => URL.revokeObjectURL(url);
  win.onload = () => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(revoke, 60_000);
    }
  };
  setTimeout(revoke, 120_000);
}
