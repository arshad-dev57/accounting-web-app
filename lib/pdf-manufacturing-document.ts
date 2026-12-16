import { generateCommercialReportLayout } from './pdf-commercial-report';
import {
  generateSalesTaxInvoicePdf,
  prepareSalesTaxInput,
  type SalesTaxInvoiceInput,
} from './pdf-sales-tax-invoice';
import { resolveSalesPrintLayout, type SalesPrintLayout } from './sales-print-settings';

export type MfgPrintSpec = {
  title: string;
  numberLabel: string;
  number: string;
  date?: string | Date | null;
  status?: string;
  partyLabel: string;
  partyName: string;
  partyDetails?: string;
  otherLabel?: string;
  otherDetails?: string;
  links?: Array<[string, string]>;
  metadata?: Array<[string, string]>;
  columns: string[];
  rows: string[][];
  notes?: string;
  totalLabel: string;
  totalValue: string;
  /** Internal reports omit the signature block so the last page is not left blank. */
  showSignature?: boolean;
};

function text(value: unknown) {
  if (value === null || value === undefined || value === '') return '';
  return String(value);
}

function labelOf(row: Record<string, unknown>, field: string) {
  return text(row[`${field}Label`]) || text(row[field]);
}

function filled(pairs: Array<[string, string] | undefined | false | ''>) {
  return pairs.filter((pair): pair is [string, string] => Boolean(pair && pair[1]));
}

const QTY_HEADINGS = /qty|quantity|produced|completed|required|transferred|consumed|minutes|count|planned|actual|forecast|time|material|operating|overhead|scrap|^total$|cost \/ unit/i;

function columnStyles(columns: string[]) {
  return Object.fromEntries(
    columns.flatMap((heading, index) => (QTY_HEADINGS.test(heading) ? [[index, { halign: 'right' as const }]] : []))
  );
}

export function workOrderPrintSpec(row: Record<string, unknown>): MfgPrintSpec {
  const item = text(row.productName) || labelOf(row, 'productId');
  const planned = Number(row.plannedQuantity) || 0;
  const produced = Number(row.producedQuantity) || 0;
  const remaining = row.remainingQuantity != null ? Number(row.remainingQuantity) : Math.max(0, planned - produced);
  return {
    title: 'Work Order',
    numberLabel: 'Work Order No',
    number: text(row.orderNumber),
    date: (row.startDate || row.createdAt) as string,
    status: text(row.status),
    partyLabel: 'Item to manufacture',
    partyName: item || 'Item',
    partyDetails: text(row.priority) ? `Priority: ${text(row.priority)}` : '',
    links: filled([['Sales Order', labelOf(row, 'salesOrderReference')]]),
    metadata: filled([
      ['BOM', labelOf(row, 'bomId')],
      ['Routing', labelOf(row, 'routingId')],
      ['Source warehouse', labelOf(row, 'sourceWarehouseId')],
      ['WIP warehouse', labelOf(row, 'wipWarehouseId')],
      ['FG warehouse', labelOf(row, 'finishedGoodsWarehouseId')],
      ['Planned end', text(row.dueDate).slice(0, 10)],
      ['Status', text(row.status)],
    ]),
    columns: ['Item', 'Qty To Manufacture', 'Manufactured', 'Remaining'],
    rows: [[item, String(planned), String(produced), String(remaining)]],
    notes: text(row.notes || row.description),
    totalLabel: 'Qty To Manufacture',
    totalValue: String(planned),
  };
}

export function jobCardPrintSpec(row: Record<string, unknown>): MfgPrintSpec {
  const item = text(row.itemName) || labelOf(row, 'finishedGood') || labelOf(row, 'productionItem');
  const materials = Array.isArray(row.items) ? row.items : [];
  const rows = materials.length
    ? materials.map((line) => {
        const material = line as Record<string, unknown>;
        return [
          text(material.itemName) || text(material.itemCode),
          text(material.uom),
          text(material.requiredQty ?? 0),
          text(material.transferredQty ?? 0),
          text(material.consumedQty ?? 0),
        ];
      })
    : [[item, text(row.stockUom), text(row.plannedQuantity), text(row.transferredQty ?? 0), text(row.completedQuantity ?? 0)]];
  return {
    title: 'Job Card',
    numberLabel: 'Job Card No',
    number: text(row.workOrderNumber),
    date: (row.postingDate || row.createdAt) as string,
    status: text(row.status),
    partyLabel: 'Item to manufacture',
    partyName: item || 'Item',
    partyDetails: filled([
      ['Operation', text(row.operationName)],
      ['Workstation', labelOf(row, 'workCenterId')],
    ]).map(([label, value]) => `${label}: ${value}`).join('\n'),
    links: filled([
      ['Sales Order', labelOf(row, 'salesOrderReference')],
    ]),
    metadata: filled([
      ['For Qty', text(row.plannedQuantity)],
      ['Completed', text(row.completedQuantity)],
      ['Source warehouse', labelOf(row, 'sourceWarehouse')],
      ['WIP warehouse', labelOf(row, 'wipWarehouse')],
      ['Target warehouse', labelOf(row, 'targetWarehouse')],
      ['Status', text(row.status)],
    ]),
    columns: materials.length
      ? ['Item', 'UOM', 'Required', 'Transferred', 'Consumed']
      : ['Item', 'UOM', 'Qty', 'Transferred', 'Completed'],
    rows,
    notes: text(row.notes),
    totalLabel: 'Qty To Manufacture',
    totalValue: text(row.plannedQuantity),
  };
}

export function manufacturingReportSpec(result: {
  doctype: string;
  columns: { key: string; label: string; type?: string }[];
  rows: Record<string, unknown>[];
  filters?: { date?: boolean; from?: string | null; to?: string | null };
}): MfgPrintSpec {
  const from = result.filters?.from || '';
  const to = result.filters?.to || '';
  const period = from && to ? `${from} to ${to}` : from || to || 'Current';
  return {
    title: result.doctype,
    numberLabel: 'Period',
    number: period,
    date: to || new Date(),
    partyLabel: 'Report',
    partyName: result.doctype,
    partyDetails: `${result.rows.length} row${result.rows.length === 1 ? '' : 's'}`,
    links: [],
    metadata: filled([
      ['From', from],
      ['To', to],
      ['Filtered by', text((result.filters as { dateBasis?: string } | undefined)?.dateBasis)],
    ]),
    showSignature: false,
    columns: result.columns.map((column) => column.label),
    rows: result.rows.map((row) =>
      result.columns.map((column) => {
        const value = row[column.key];
        if (value === null || value === undefined || value === '') return '';
        if (column.type === 'date') return String(value).slice(0, 10);
        if (column.type === 'number' || column.type === 'currency') {
          const num = Number(value);
          return Number.isFinite(num) ? num.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(value);
        }
        return String(value);
      })
    ),
    totalLabel: 'Rows',
    totalValue: String(result.rows.length),
  };
}

function dateText(value?: string | Date | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value).slice(0, 10)
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function activeCompanyPrintIdentity() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const id = localStorage.getItem('bisonstechs_active_company_id') || '';
    const cache = JSON.parse(localStorage.getItem('bisonstechs_companies_cache') || 'null') as {
      companies?: Array<{
        id?: string;
        name?: string;
        address?: string;
        phone?: string;
        taxRegistrationNumber?: string;
        logo?: string;
      }>;
    } | null;
    const company = (cache?.companies || []).find((row) => row.id === id);
    if (!company?.name) return null;
    return {
      name: String(company.name),
      address: String(company.address || ''),
      phone: String(company.phone || ''),
      tax: String(company.taxRegistrationNumber || ''),
      logo: String(company.logo || ''),
    };
  } catch {
    return null;
  }
}

export async function generateManufacturingPdf(spec: MfgPrintSpec, companyInfo?: Record<string, unknown>) {
  const selected = await resolveSalesPrintLayout();
  const layout: SalesPrintLayout = selected || 'confirmation';
  const { input, branding } = await prepareSalesTaxInput(
    (doc: MfgPrintSpec, company): SalesTaxInvoiceInput => ({
      documentTitle: doc.title,
      documentNumberLabel: doc.numberLabel,
      invoiceNumber: doc.number || '—',
      invoiceDate: doc.date || new Date(),
      statusLabel: doc.status,
      supplier: {
        name: company.name || 'Company',
        address: company.address,
        phone: company.phone,
        strn: company.strn,
        ntn: company.ntn,
      },
      billTo: {
        name: doc.partyName || doc.title,
        address: doc.partyDetails,
      },
      items: [],
      comments: doc.notes,
      logo: company.logo,
    }),
    spec,
    companyInfo,
    { fbrEnabled: false, documentTitle: spec.title, documentNumberLabel: spec.numberLabel }
  );
  const activeCompany = activeCompanyPrintIdentity();
  if (activeCompany) {
    const savedName = input.supplier.name;
    input.supplier.name = activeCompany.name;
    if (activeCompany.address) input.supplier.address = activeCompany.address;
    if (activeCompany.phone) input.supplier.phone = activeCompany.phone;
    if (activeCompany.tax) {
      input.supplier.strn = activeCompany.tax;
      input.supplier.ntn = activeCompany.tax;
    }
    if (savedName && savedName !== activeCompany.name && !activeCompany.logo) input.logo = undefined;
    else if (activeCompany.logo) input.logo = activeCompany.logo;
  }
  const table = {
    head: [spec.columns],
    body: spec.rows.length ? spec.rows : [spec.columns.map(() => '')],
    columnStyles: columnStyles(spec.columns),
    showHead: 'everyPage' as const,
  };
  const summary = [[spec.totalLabel, spec.totalValue]];
  const showSignature = spec.showSignature !== false && branding.showSignature;
  const showLogo = Boolean(input.logo) && branding.showLogo;
  const companyAddress = [
    input.supplier.address,
    input.supplier.strn && `STRN ${input.supplier.strn}`,
    input.supplier.ntn && `NTN ${input.supplier.ntn}`,
  ].filter(Boolean).join('\n');

  if (layout === 'sales_tax') {
    return generateSalesTaxInvoicePdf({
      ...input,
      purchase: {
        companyParty: 'supplier',
        leftPartyLabel: 'COMPANY',
        buyerLabel: spec.partyLabel.toUpperCase(),
        references: spec.metadata || [],
        headerLines: spec.links || [],
        table,
        summary,
        showLogo,
        showSignature,
        showPageNumbers: branding.showPageNumbers,
        footerText: branding.footerText,
      },
    });
  }

  return generateCommercialReportLayout(layout, {
    title: spec.title,
    number: [spec.numberLabel, spec.number || '—'],
    date: ['Date', dateText(spec.date)],
    status: spec.status,
    company: input.supplier.name,
    companyAddress,
    department: 'Manufacturing',
    partyLabel: spec.partyLabel,
    supplier: spec.partyName,
    supplierDetails: spec.partyDetails,
    shipTo: spec.otherDetails ? [spec.otherLabel || 'Details', spec.otherDetails] : undefined,
    billTo: [spec.partyName, spec.partyDetails].filter(Boolean).join('\n'),
    metadata: spec.metadata || [],
    links: spec.links || [],
    terms: [],
    table,
    totals: [],
    totalLabel: spec.totalLabel,
    totalValue: spec.totalValue,
    noteLabel: 'Notes',
    notes: spec.notes || '',
    logo: showLogo ? input.logo : undefined,
    signature: input.signature,
    showSignature,
    showPageNumbers: branding.showPageNumbers,
    footerText: branding.footerText,
  });
}
