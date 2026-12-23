import { generateCommercialReportLayout, type CommercialBlock } from './pdf-commercial-report';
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
  /** Sales letterhead stays; these sections replace the single item table. */
  blocks?: CommercialBlock[];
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

const QTY_HEADINGS = /qty|quantity|produced|completed|required|transferred|consumed|minutes|count|planned|actual|forecast|time|material|operating|overhead|scrap|^total$|cost \/ unit|rate|amount|damage|cost/i;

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
    totalLabel: Number((row.costing as { actualCost?: number } | undefined)?.actualCost || row.actualCost || 0)
      ? 'Actual production cost'
      : 'Qty To Manufacture',
    totalValue: Number((row.costing as { actualCost?: number } | undefined)?.actualCost || row.actualCost || 0)
      ? moneyText((row.costing as { actualCost?: number } | undefined)?.actualCost || row.actualCost)
      : String(planned),
    blocks: [...(materialRequirementBlocks(row) || []), ...costingPrintBlocks(row)],
  };
}

function costingPrintBlocks(row: Record<string, unknown>): CommercialBlock[] {
  const costing = (row.costing || {}) as {
    plannedCost?: number;
    actualCost?: number;
    unitCost?: number;
    breakdown?: Array<Record<string, unknown>>;
  };
  const lines = Array.isArray(costing.breakdown) ? costing.breakdown : [];
  if (!lines.length && !costing.actualCost && !row.actualCost) return [];
  return [
    {
      kind: 'pair',
      leftTitle: 'Planned vs actual',
      left: [
        ['Planned cost', moneyText(costing.plannedCost || row.plannedCost)],
        ['Actual cost', moneyText(costing.actualCost || row.actualCost)],
      ],
      rightTitle: 'Finished goods',
      right: [
        ['Good quantity', String(row.producedQuantity || 0)],
        ['Actual cost / unit', moneyText(costing.unitCost || row.unitCost)],
      ],
    },
    {
      kind: 'table',
      title: 'Cost breakdown',
      columns: ['Category', 'Planned', 'Actual', 'Variance', 'Qty/Hours', 'Rate', 'Formula', 'Source'],
      rows: lines.map((line) => [
        text(line.category),
        moneyText(line.planned),
        moneyText(line.actual),
        moneyText(line.variance),
        text(line.quantity),
        moneyText(line.rate),
        text(line.formula),
        text(line.sourceDocument),
      ]),
    },
  ];
}

function materialRequirementBlocks(row: Record<string, unknown>): CommercialBlock[] | undefined {
  const materials = Array.isArray(row.materialRequirements)
    ? row.materialRequirements
    : Array.isArray((row.completionReport as { materials?: unknown[] } | undefined)?.materials)
      ? ((row.completionReport as { materials: unknown[] }).materials)
      : [];
  if (!materials.length) return undefined;
  return [
    {
      kind: 'table',
      title: 'Material requirement and damage',
      columns: ['Component', 'UOM', 'Planned normal', 'Expected damage', 'Total req.', 'Actual normal', 'Actual damage', 'Variance'],
      rows: materials.map((line) => {
        const material = line as Record<string, unknown>;
        return [
          text(material.productName) || 'Material',
          text(material.unit),
          qtyText(material.plannedNormal),
          qtyText(material.expectedDamage),
          qtyText(material.totalRequirement),
          material.usageRecorded ? qtyText(material.actualNormal) : '—',
          material.usageRecorded ? qtyText(material.actualDamage) : '—',
          material.damageVariance == null ? '—' : qtyText(material.damageVariance),
        ];
      }),
    },
  ];
}

function readable(value: unknown) {
  const raw = text(value);
  if (!raw || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) return '';
  return raw;
}

function amount(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function qtyText(value: unknown, unit?: string) {
  return [amount(value), unit].filter(Boolean).join(' ');
}

function clockText(value: unknown) {
  if (!value) return '';
  const raw = String(value);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return text(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw) || /T00:00:00(\.000)?Z$/.test(raw)) {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  return date.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function postedOn(value: unknown) {
  const raw = text(value);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return raw;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function durationText(minutes: unknown) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) return '';
  const hours = Math.floor(n / 60);
  const mins = Math.round(n % 60);
  if (hours && mins) return `${hours}h ${mins}m`;
  if (hours) return `${hours}h`;
  return `${mins}m`;
}

function timeLogRows(row: Record<string, unknown>) {
  const operator = labelOf(row, 'employeeId');
  const logs = Array.isArray(row.timeLogs) ? row.timeLogs : [];
  const rows = logs.map((line) => {
    const log = line as Record<string, unknown>;
    return [
      readable(log.employee) || readable(log.employeeName) || operator || '—',
      clockText(log.fromTime) || '—',
      clockText(log.toTime) || '—',
      durationText(log.timeInMins) || '—',
    ];
  });
  if (rows.length) return rows;
  if (row.startTime || row.endTime || row.totalTimeInMins || operator) {
    return [[
      operator || '—',
      clockText(row.startTime) || '—',
      clockText(row.endTime) || '—',
      durationText(row.totalTimeInMins) || '—',
    ]];
  }
  return [];
}

export function jobCardPrintSpec(row: Record<string, unknown>): MfgPrintSpec {
  const item = text(row.itemName) || labelOf(row, 'finishedGood') || labelOf(row, 'productionItem');
  const unit = text(row.stockUom);
  const materials = Array.isArray(row.items) ? row.items : [];
  const planned = row.plannedQuantity;
  const completed = row.completedQuantity;
  const rejected = row.rejectedQuantity;
  const pending = row.pendingQty != null ? row.pendingQty : Math.max(0, Number(planned) - Number(completed) || 0);
  const materialRows = materials.map((line, index) => {
    const material = line as Record<string, unknown>;
    const lineUnit = text(material.uom) || unit;
    return [
      String(index + 1),
      text(material.itemName) || readable(material.itemCode) || 'Material',
      readable(material.specification) || readable(material.description) || '—',
      qtyText(material.normalQty ?? material.requiredQty, lineUnit),
      qtyText(material.expectedDamageQty, lineUnit),
      qtyText(material.requiredQty, lineUnit),
      qtyText(material.transferredQty, lineUnit),
      material.usageRecorded ? qtyText(material.consumedQty, lineUnit) : '—',
      material.usageRecorded ? qtyText(material.damagedQty, lineUnit) : '—',
    ];
  });
  const workOrder = labelOf(row, 'productionOrderId');
  const salesOrder = labelOf(row, 'salesOrderReference');
  const template = text(row.qualityInspectionTemplate);
  const inspection = readable(row.qualityInspection);
  const operator = labelOf(row, 'employeeId');
  const blocks: CommercialBlock[] = [
    {
      kind: 'refs',
      rows: [
        ['Job Card No', text(row.workOrderNumber) || '—', 'Work Order No', workOrder || '—'],
        ['Sales Order No', salesOrder || '—', 'Date', postedOn(row.postingDate || row.createdAt) || '—'],
      ],
    },
    {
      kind: 'pair',
      leftTitle: 'Job Information',
      left: [
        ['Product', item || '—'],
        ['Operation', text(row.operationName) || '—'],
        ['Workstation', labelOf(row, 'workCenterId') || '—'],
        ['Status', text(row.status) || '—'],
      ],
      rightTitle: 'Production Summary',
      right: [
        ['Planned', qtyText(planned, unit) || '—'],
        ['Completed', qtyText(completed, unit) || '—'],
        ['Rejected', qtyText(rejected, unit) || '—'],
        ['Pending', qtyText(pending, unit) || '—'],
      ],
    },
    {
      kind: 'table',
      title: 'Materials for this operation',
      columns: ['No', 'Material / Item', 'Specification', 'Normal', 'Expected damage', 'Total req.', 'Issued', 'Actual normal', 'Actual damage'],
      rows: materialRows,
    },
    {
      kind: 'table',
      title: 'Time Log',
      columns: ['Operator', 'Start', 'Finish', 'Worked Time'],
      rows: timeLogRows(row),
    },
    {
      kind: 'pair',
      leftTitle: 'Actual operation cost',
      left: [
        ['Labour', moneyText((row.operationCosting as { labourCost?: number } | undefined)?.labourCost || row.labourCost)],
        ['Labour formula', text((row.operationCosting as { formulaLabour?: string } | undefined)?.formulaLabour) || '—'],
      ],
      rightTitle: 'Machine',
      right: [
        ['Machine cost', moneyText((row.operationCosting as { machineCost?: number } | undefined)?.machineCost || row.machineCost)],
        ['Machine formula', text((row.operationCosting as { formulaMachine?: string } | undefined)?.formulaMachine) || '—'],
      ],
    },
    {
      kind: 'split',
      leftTitle: 'Quality',
      left: [
        template ? `Template: ${template}` : 'Template: —',
        inspection ? `Inspection: ${inspection}` : 'No inspection recorded',
      ],
      rightTitle: 'QC result',
      right: ['Pending'],
    },
    ...(text(row.notes) ? [{
      kind: 'table' as const,
      title: 'Notes',
      columns: ['Notes'],
      rows: [[text(row.notes)]],
    }] : []),
    {
      kind: 'signatures',
      labels: ['Prepared by', 'Operator Signature', 'QC Signature', 'Supervisor Approval'],
      notes: [postedOn(row.postingDate || row.createdAt), operator, '', ''],
    },
  ];
  return {
    title: 'Job Card',
    numberLabel: 'Job Card No',
    number: text(row.workOrderNumber),
    date: (row.postingDate || row.createdAt) as string,
    status: text(row.status),
    partyLabel: 'Item to manufacture',
    partyName: item || 'Item',
    partyDetails: '',
    links: [],
    metadata: [],
    columns: ['No', 'Material / Item', 'Specification', 'Normal', 'Expected damage', 'Total req.', 'Issued', 'Actual normal', 'Actual damage'],
    rows: materialRows,
    notes: text(row.notes),
    totalLabel: 'Qty To Manufacture',
    totalValue: qtyText(planned, unit),
    showSignature: false,
    blocks,
  };
}

function moneyText(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0.00';
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function jsonRows(value: unknown) {
  return Array.isArray(value) ? value : [];
}

export function bomPrintSpec(row: Record<string, unknown>): MfgPrintSpec {
  const item = text(row.productName) || labelOf(row, 'productId');
  const unit = text(row.uom) || 'Nos';
  const quantity = row.quantity;
  const components = jsonRows(row.components);
  const operations = jsonRows(row.operations);
  const secondaryItems = jsonRows(row.secondaryItems);
  const materialRows = components.map((line, index) => {
    const material = line as Record<string, unknown>;
    const lineUnit = text(material.unitOfMeasure) || unit;
    const damage = material.expectedDamagePerUnit ?? material.expectedDamageQty ?? 0;
    const total = material.totalIssuePerUnit ?? material.quantity;
    return [
      String(index + 1),
      text(material.componentName) || labelOf(material, 'componentId') || readable(material.componentId) || 'Material',
      qtyText(material.quantity, lineUnit),
      Number(damage) ? qtyText(damage, lineUnit) : '—',
      qtyText(total, lineUnit),
      moneyText(material.rate),
      moneyText(material.estimatedCost ?? Number(material.quantity || 0) * Number(material.rate || 0)),
    ];
  });
  const operationRows = operations.map((line, index) => {
    const op = line as Record<string, unknown>;
    return [
      String(op.sequenceId || index + 1),
      text(op.operation) || 'Operation',
      labelOf(op, 'workstation') || readable(op.workstation) || '—',
      durationText(op.timeInMins) || qtyText(op.timeInMins) || '—',
    ];
  });
  const secondaryRows = secondaryItems.map((line, index) => {
    const itemRow = line as Record<string, unknown>;
    return [
      String(index + 1),
      labelOf(itemRow, 'itemCode') || readable(itemRow.itemCode) || text(itemRow.itemName) || 'Item',
      qtyText(itemRow.qty),
      moneyText(itemRow.rate),
      moneyText(itemRow.amount),
    ];
  });
  const totalCost = row.totalEstimatedCost ?? Math.max(0, Number(row.rawMaterialCost || 0) + Number(row.operatingCost || 0) - Number(row.secondaryItemsCost || 0));
  const blocks: CommercialBlock[] = [
    {
      kind: 'refs',
      rows: [
        ['BOM No', text(row.bomNumber) || '—', 'Date', postedOn(row.effectiveFrom || row.createdAt) || '—'],
        ['Status', text(row.status) || '—', 'Version', text(row.version) || '—'],
      ],
    },
    {
      kind: 'pair',
      leftTitle: 'Item to Manufacture',
      left: [
        ['Item', item || '—'],
        ['Quantity', qtyText(quantity, unit) || '—'],
        ['Routing', labelOf(row, 'routingId') || '—'],
        ['Default BOM', row.isDefault ? 'Yes' : 'No'],
      ],
      rightTitle: 'Costing',
      right: [
        ['Raw material', moneyText(row.rawMaterialCost)],
        ['Labour', moneyText(row.labourCost)],
        ['Machine', moneyText(row.machineCost)],
        ['Overhead', moneyText(row.overheadCost)],
        ['Operating', moneyText(row.operatingCost)],
        ['Secondary', moneyText(row.secondaryItemsCost)],
        ['Total planned cost', moneyText(totalCost)],
      ],
    },
    {
      kind: 'table',
      title: 'Components',
      columns: ['No', 'Item', 'Qty', 'Damage', 'Total', 'Rate', 'Amount'],
      rows: materialRows,
    },
    ...(operationRows.length
      ? [{
          kind: 'table' as const,
          title: 'Operations',
          columns: ['Seq', 'Operation', 'Workstation', 'Time'],
          rows: operationRows,
        }]
      : []),
    ...(secondaryRows.length
      ? [{
          kind: 'table' as const,
          title: 'Secondary Items',
          columns: ['No', 'Item', 'Qty', 'Rate', 'Amount'],
          rows: secondaryRows,
        }]
      : []),
    ...(filled([
      ['Source warehouse', labelOf(row, 'defaultSourceWarehouse')],
      ['Target warehouse', labelOf(row, 'defaultTargetWarehouse')],
      ['Inspection', text(row.qualityInspectionTemplate)],
    ]).length
      ? [{
          kind: 'split' as const,
          leftTitle: 'Warehouses',
          left: [
            `Source: ${labelOf(row, 'defaultSourceWarehouse') || '—'}`,
            `Target: ${labelOf(row, 'defaultTargetWarehouse') || '—'}`,
          ],
          rightTitle: 'Quality',
          right: [
            row.inspectionRequired ? 'Inspection required' : 'No inspection required',
            text(row.qualityInspectionTemplate) ? `Template: ${text(row.qualityInspectionTemplate)}` : 'Template: —',
          ],
        }]
      : []),
    ...(text(row.notes || row.description)
      ? [{
          kind: 'table' as const,
          title: 'Notes',
          columns: ['Notes'],
          rows: [[text(row.notes || row.description)]],
        }]
      : []),
    {
      kind: 'signatures',
      labels: ['Prepared by', 'Checked by', 'Approved by'],
      notes: [postedOn(row.effectiveFrom || row.createdAt), '', ''],
    },
  ];
  return {
    title: 'Bill of Materials',
    numberLabel: 'BOM No',
    number: text(row.bomNumber),
    date: (row.effectiveFrom || row.createdAt) as string,
    status: text(row.status),
    partyLabel: 'Item to Manufacture',
    partyName: item || 'Item',
    partyDetails: qtyText(quantity, unit),
    links: filled([['Routing', labelOf(row, 'routingId')]]),
    metadata: filled([
      ['Version', text(row.version)],
      ['Default', row.isDefault ? 'Yes' : 'No'],
      ['Source warehouse', labelOf(row, 'defaultSourceWarehouse')],
      ['Target warehouse', labelOf(row, 'defaultTargetWarehouse')],
      ['Status', text(row.status)],
    ]),
    columns: ['No', 'Item', 'Qty', 'Damage', 'Total', 'Rate', 'Amount'],
    rows: materialRows,
    notes: text(row.notes || row.description),
    totalLabel: 'Total Cost',
    totalValue: moneyText(totalCost),
    showSignature: false,
    blocks,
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

  const reportLayout = layout === 'sales_tax' ? 'procurement' : layout;
  if (spec.blocks?.length) {
    return generateCommercialReportLayout(reportLayout, {
      title: spec.title,
      number: [spec.numberLabel, spec.number || '—'],
      date: ['Date', dateText(spec.date)],
      status: spec.status,
      company: input.supplier.name,
      companyAddress,
      department: 'Manufacturing',
      partyLabel: spec.partyLabel,
      supplier: '',
      supplierDetails: '',
      metadata: [],
      links: spec.links || [],
      terms: [],
      table,
      totals: [],
      totalLabel: '',
      totalValue: '',
      noteLabel: 'Notes',
      notes: spec.notes || '',
      logo: showLogo ? input.logo : undefined,
      signature: input.signature,
      showSignature: false,
      showPageNumbers: branding.showPageNumbers,
      footerText: branding.footerText,
      blocks: spec.blocks,
    });
  }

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
