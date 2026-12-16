import type { ReturnModel } from '../app/api/salesretuns/route';
import type { CompanyInfo } from './pdf-generator';
import { formatPartyAddress } from './pdf-generator';
import { generateCommercialReportLayout } from './pdf-commercial-report';
import {
  buildSalesTaxDeliveryInput,
  buildSalesTaxInvoiceInput,
  buildSalesTaxOrderInput,
  generateSalesTaxInvoicePdf,
  prepareSalesTaxInput,
} from './pdf-sales-tax-invoice';
import type { SalesPrintLayout } from './sales-print-settings';

export type SalesDocumentKind = 'order' | 'delivery' | 'invoice' | 'return';

type SalesDocumentData = {
  invoiceNumber?: string;
  deliveryNumber?: string;
  orderNumber?: string;
  customerId?: string;
  customer?: { code?: string | null };
  invoiceStatus?: string;
  orderStatus?: string;
  deliveryStatus?: string;
  status?: string;
  returnStatus?: string;
  returnNumber?: string;
  returnDate?: string;
  returnType?: string;
  returnMethod?: string;
  totalRefund?: number;
  restockingFee?: number;
  shippingCost?: number;
  reason?: string;
  notes?: string;
  grandTotal?: number | null;
  currency?: { code?: string; decimalPlaces?: number } | null;
  salesOrder?: { currency?: { code?: string; decimalPlaces?: number }; shippingAddress?: unknown };
  shippingAddress?: unknown;
  billingAddress?: unknown;
  paymentTerms?: string;
  jobCardNumber?: string;
  dueDate?: string;
  expectedDeliveryDate?: string;
  items?: {
    sku?: string;
    unit?: string;
    product?: { sku?: string; stockUnitName?: string };
    productName?: string;
    returnQuantity?: number;
    refundAmount?: number;
    condition?: string;
    unitPrice?: number;
  }[];
};

const labels = {
  order: 'Sales Order',
  delivery: 'Delivery Note',
  invoice: 'Sales Tax Invoice',
  return: 'Sales Return',
};

function dateText(value?: string | Date) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function returnAsDocument(data: SalesDocumentData) {
  return {
    ...data,
    invoiceNumber: data.returnNumber,
    invoiceDate: data.returnDate,
    items: data.items?.map((item) => ({
      ...item,
      quantity: item.returnQuantity,
      lineTotal: item.refundAmount,
    })),
    notes: [data.reason, data.notes].filter(Boolean).join('\n'),
  };
}

export async function generateSalesDocumentPdf(
  kind: SalesDocumentKind,
  data: SalesDocumentData | ReturnModel,
  layout: SalesPrintLayout,
  company?: CompanyInfo
) {
  const builder = kind === 'order' ? buildSalesTaxOrderInput
    : kind === 'delivery' ? buildSalesTaxDeliveryInput : buildSalesTaxInvoiceInput;
  const { input, branding } = await prepareSalesTaxInput(
    builder,
    kind === 'return' ? returnAsDocument(data) : data,
    company,
    kind === 'return' ? { fbrEnabled: false, documentTitle: 'Sales Return', documentNumberLabel: 'Return No' } : undefined
  );
  const sales: SalesDocumentData = data;
  const currency = sales.currency ?? sales.salesOrder?.currency;
  const currencyCode = currency?.code || 'PKR';
  const decimals = currency?.decimalPlaces ?? 2;
  const money = (amount: number) => amount.toLocaleString('en-PK', {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  });
  const sum = (field: 'value' | 'taxAmount' | 'furtherTax' | 'invoiceAmount') =>
    input.items.reduce((total, line) => total + line[field], 0);
  const total = kind === 'return' ? sales.totalRefund ?? sum('invoiceAmount')
    : sales.grandTotal ?? sum('invoiceAmount');
  const totalLabel = kind === 'return' ? 'Total Refund' : 'Grand Total';
  const returnTotals = [
    ['Items', money(sum('invoiceAmount'))],
    ...(sales.restockingFee ? [['Restocking Fee', money(sales.restockingFee)]] : []),
    ...(sales.shippingCost ? [['Shipping Cost', money(sales.shippingCost)]] : []),
  ];

  if (layout === 'sales_tax') {
    if (kind !== 'return') return generateSalesTaxInvoicePdf(input);
    return generateSalesTaxInvoicePdf({
      ...input,
      purchase: {
        companyParty: 'supplier',
        leftPartyLabel: 'SELLER',
        buyerLabel: 'CUSTOMER',
        references: [
          ['Order No', sales.orderNumber || ''],
          ['Status', sales.returnStatus || ''],
          ['Currency', currencyCode],
        ].filter(([, value]) => value),
        table: {
          head: [['#', 'Description', 'Returned Qty', 'Unit Price', 'Refund', 'Condition']],
          body: input.items.map((line, index) => [
            String(index + 1), line.description, String(line.qty), money(line.price), money(line.invoiceAmount),
            sales.items?.[index]?.condition || '',
          ]),
          columnStyles: {
            0: { cellWidth: 8 },
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { halign: 'right' },
          },
        },
        summary: [...returnTotals, [totalLabel, money(total)]],
        showLogo: branding.showLogo,
        showSignature: branding.showSignature,
        showPageNumbers: branding.showPageNumbers,
        footerText: branding.footerText,
      },
    });
  }

  const status = sales.invoiceStatus || sales.orderStatus || sales.deliveryStatus || sales.returnStatus || sales.status;
  const customerDetails = [
    input.billTo.address, input.billTo.phone, input.billTo.strn && `STRN ${input.billTo.strn}`,
    input.billTo.ntn && `NTN ${input.billTo.ntn}`,
  ].filter(Boolean).join('\n');
  const shipTo = formatPartyAddress(sales.shippingAddress || sales.salesOrder?.shippingAddress) || input.billTo.address;
  const date = dateText(input.invoiceDate);
  const expectedDate = dateText(sales.expectedDeliveryDate);
  const furtherTax = kind !== 'return' && input.items.some((line) => line.furtherTax !== 0);
  const headings = layout === 'procurement'
    ? ['Item', 'Material', 'Description', 'Quantity', 'Unit Price']
    : layout === 'confirmation'
      ? ['Item Number', 'Description', 'Quantity', 'Unit', 'Unit Price']
      : ['Line', 'Item / Description', 'UOM', 'Quantity', 'Price'];
  const showDiscount = kind !== 'return' && input.items.some((line) => Number(line.discountPct) > 0);
  headings.push(...(kind === 'return' ? ['Condition', 'Refund']
    : [
      ...(showDiscount ? ['Disc %'] : []),
      'Tax %',
      'Tax',
      ...(furtherTax ? ['Further Tax'] : []),
      'Amount',
    ]));
  const rows = input.items.map((line, index) => {
    const item = sales.items?.[index];
    const sku = item?.sku || item?.product?.sku || '';
    const unit = item?.unit || item?.product?.stockUnitName || '';
    const description = [line.description, line.hsCode && `HS ${line.hsCode}`].filter(Boolean).join('\n');
    const quantity = String(line.qty);
    const price = money(line.price);
    const cells = layout === 'procurement'
      ? [String((index + 1) * 10).padStart(5, '0'), sku, description, [quantity, unit].filter(Boolean).join(' '), price]
      : layout === 'confirmation'
        ? [sku || String(index + 1), description, quantity, unit, price]
        : [String(index + 1), [sku, description].filter(Boolean).join(' / '), unit, quantity, price];
    const amount = money(line.invoiceAmount);
    return [...cells, ...(kind === 'return' ? [item?.condition || '', amount]
      : [
        ...(showDiscount ? [`${Number(line.discountPct || 0)}%`] : []),
        `${line.ratePct}%`,
        money(line.taxAmount),
        ...(furtherTax ? [money(line.furtherTax)] : []),
        amount,
      ])];
  });
  const discountTotal = Number(
    (sales as any).discountTotal ?? (sales as any).totalDiscount ?? input.discountTotal ?? 0
  );
  const lineDiscount = input.items.reduce((total, line) => {
    const gross = (Number(line.qty) || 0) * (Number(line.price) || 0);
    return total + (gross * (Number(line.discountPct) || 0)) / 100;
  }, 0);
  const shownDiscount = discountTotal > 0 ? discountTotal : lineDiscount;
  const totals = kind === 'return' ? returnTotals : [
    ['Subtotal', money(Number((sales as any).subtotal) || sum('value') + shownDiscount)],
    ...(shownDiscount > 0 ? [['Discount', `-${money(shownDiscount)}`]] : []),
    ...(sum('taxAmount') ? [['Tax', money(sum('taxAmount'))]] : []),
    ...(furtherTax ? [['Further Tax', money(sum('furtherTax'))]] : []),
    ...(Number((sales as any).shippingCharges) > 0
      ? [['Shipping', money(Number((sales as any).shippingCharges))]]
      : []),
    ...(Number((sales as any).otherCharges) > 0
      ? [['Other Charges', money(Number((sales as any).otherCharges))]]
      : []),
  ];
  return generateCommercialReportLayout(layout, {
    title: labels[kind],
    number: [input.documentNumberLabel || 'Document No', input.invoiceNumber],
    date: ['Date', date],
    status,
    company: input.supplier.name,
    companyAddress: [input.supplier.address, input.supplier.strn && `STRN ${input.supplier.strn}`,
      input.supplier.ntn && `NTN ${input.supplier.ntn}`].filter(Boolean).join('\n'),
    department: 'Sales',
    partyLabel: 'Customer',
    supplier: input.billTo.name,
    supplierDetails: customerDetails,
    shipTo: [kind === 'return' ? 'Return To' : 'Ship To',
      kind === 'return' ? [input.supplier.name, input.supplier.address].filter(Boolean).join('\n')
        : [input.billTo.name, shipTo].filter(Boolean).join('\n')],
    billTo: [input.billTo.name, formatPartyAddress(sales.billingAddress) || input.billTo.address].filter(Boolean).join('\n'),
    links: kind === 'invoice' && sales.jobCardNumber
      ? [['Job Card No', sales.jobCardNumber]]
      : undefined,
    metadata: [
      ['Customer ID', sales.customer?.code || ''],
      ['Status', status || ''],
      ['Order No', kind === 'return' || kind === 'delivery' ? sales.orderNumber || '' : ''],
      ['Job Card No', kind === 'invoice' ? sales.jobCardNumber || '' : ''],
      ['Delivery No', kind === 'invoice' ? sales.deliveryNumber || '' : ''],
      ['Return Type', sales.returnType || ''],
      ['Return Method', sales.returnMethod || ''],
      ['Due Date', dateText(sales.dueDate)],
    ],
    terms: [['Currency', currencyCode], ['Payment Terms', sales.paymentTerms || ''],
      ...(expectedDate && layout !== 'grid' ? [['Requested Delivery', expectedDate] as [string, string]] : [])]
      .filter(([, value]) => value) as [string, string][],
    schedule: expectedDate ? ['Requested Delivery', expectedDate] : undefined,
    table: {
      head: [headings],
      body: rows,
      columnStyles: Object.fromEntries(headings.flatMap((heading, index) =>
        ['Quantity', 'Unit Price', 'Price', 'Disc %', 'Tax %', 'Tax', 'Further Tax', 'Amount', 'Refund'].includes(heading)
          ? [[index, { halign: 'right' as const }]] : [])),
    },
    totals,
    totalLabel,
    totalValue: `${currencyCode} ${money(total)}`,
    noteLabel: 'Notes',
    notes: input.comments || '',
    logo: branding.showLogo ? input.logo : undefined,
    signature: input.signature,
    showSignature: branding.showSignature,
    showPageNumbers: branding.showPageNumbers,
    footerText: branding.footerText,
    fbr: input.fbrEnabled ? input : undefined,
  });
}
