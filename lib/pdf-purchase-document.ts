import type { GoodsReceivingModel } from '../app/api/goodsrecieving/route';
import type { PurchaseInvoiceModel } from '../app/api/purchaseinvoice/route';
import type { PurchaseOrderModel } from '../app/api/purchaseorder/route';
import type { CompanyInfo } from './pdf-generator';
import { formatPartyAddress, resolveSupplierPrintAddress, sanitizeInvoiceNotes } from './pdf-generator';
import { generateSalesTaxInvoicePdf } from './pdf-sales-tax-invoice';
import { loadPurchasePrintSettingsForPrint, type PurchasePrintSettings } from './purchase-print-settings';

export type PurchaseDocument =
  | { kind: 'order'; data: PurchaseOrderModel }
  | { kind: 'receipt'; data: GoodsReceivingModel }
  | { kind: 'invoice'; data: PurchaseInvoiceModel };

const DOCUMENT_FORMAT = {
  order: { title: 'Purchase Order', numberLabel: 'PO No', buyerLabel: 'BUYER' },
  receipt: { title: 'Goods Receiving Note', numberLabel: 'GRN No', buyerLabel: 'RECEIVED BY' },
  invoice: { title: 'Purchase Invoice', numberLabel: 'Invoice No', buyerLabel: 'BILL TO' },
};

type ProductFields = {
  productName?: string;
  sku?: string;
  hsCode?: string | null;
  product?: { name?: string; sku?: string; hsCode?: string | null } | null;
};

function description(item: ProductFields) {
  return item.productName || item.product?.name || item.sku || item.product?.sku || 'Item';
}

function displayDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB');
}

function documentDetails(document: PurchaseDocument) {
  if (document.kind === 'order') {
    const order = document.data;
    return {
      number: order.orderNumber,
      date: order.orderDate,
      references: [
        ['Expected Delivery', displayDate(order.expectedDeliveryDate)],
        ['Requisition No', order.purchaseRequisitionNumber],
        ['Status', order.status],
      ],
      terms: order.termsConditions,
    };
  }
  if (document.kind === 'receipt') {
    const receipt = document.data;
    return {
      number: receipt.grnNumber,
      date: receipt.receivingDate,
      references: [
        ['PO No', receipt.purchaseOrderNumbers || receipt.purchaseOrderNumber],
        ['Received By', receipt.receivedBy],
        ['Status', receipt.status],
      ],
      terms: '',
    };
  }
  const invoice = document.data;
  const sourceNumbers = (type: string) => invoice.sources
    ?.filter((source) => source.sourceType.toUpperCase() === type)
    .map((source) => source.sourceNumber)
    .filter(Boolean)
    .join(', ');
  return {
    number: invoice.invoiceNumber,
    date: invoice.invoiceDate,
    references: [
      ['Supplier Invoice No', invoice.supplierInvoiceNo],
      ['Supplier Invoice Date', displayDate(invoice.supplierInvoiceDate)],
      ['Due Date', displayDate(invoice.dueDate)],
      ['PO No', sourceNumbers('PO') || invoice.purchaseOrderNumber],
      ['GRN No', sourceNumbers('GRN') || invoice.grnNumber],
      ['Reference', invoice.referenceNo],
      ['Payment Terms', invoice.paymentTerms],
      ['Shipping', invoice.shippingMethod],
      ['Delivery Terms', invoice.deliveryTerms],
      ['Deliver To', invoice.deliveryAddress],
      ['Status', invoice.invoiceStatus],
    ],
    terms: invoice.termsConditions,
  };
}

function formatAmount(value: number | undefined, decimals: number, maxDecimals = decimals) {
  return (Number(value) || 0).toLocaleString('en-PK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: maxDecimals,
  });
}

function receiptAmounts(receipt: GoodsReceivingModel) {
  const items = receipt.items || [];
  const defaultCurrency = receipt.currency || receipt.purchaseOrder?.currency || { code: 'PKR', decimalPlaces: 2 };
  const sourceCurrencies = new Map(receipt.purchaseOrders?.map((order) => [
    order.purchaseOrderId, order.purchaseOrder?.currency,
  ]));
  const totals = new Map<string, { minorUnits: number; decimals: number }>();
  const receivedByUnit = new Map<string, number>();
  const body = items.map((item, index) => {
    const quantity = Number(item.receivingQuantity) || 0;
    const price = Number(item.unitPrice ?? item.purchaseOrderItem?.unitPrice) || 0;
    const unit = item.unit?.trim() || '';
    const unitKey = unit.toLowerCase();
    receivedByUnit.set(unitKey, (receivedByUnit.get(unitKey) || 0) + quantity);

    const sourceCurrency = item.purchaseOrderId && item.purchaseOrderId !== receipt.purchaseOrderId
      ? sourceCurrencies.get(item.purchaseOrderId)
      : undefined;
    const currency = sourceCurrency || defaultCurrency;
    const decimals = currency.decimalPlaces ?? 2;
    const scale = 10 ** decimals;
    const lineValue = quantity * price;
    const minorUnits = Math.round((lineValue + Number.EPSILON * Math.abs(lineValue)) * scale);
    const previous = totals.get(currency.code)?.minorUnits || 0;
    totals.set(currency.code, { minorUnits: previous + minorUnits, decimals });

    return [
      String(index + 1),
      description(item),
      item.sku || '',
      unit,
      String(item.orderedQuantity ?? ''),
      String(item.receivingQuantity ?? ''),
      String(item.remainingQuantity ?? ''),
      formatAmount(price, decimals, Math.max(decimals, 6)),
      formatAmount(minorUnits / scale, decimals),
      currency.code,
    ];
  });

  const received = Array.from(receivedByUnit, ([unit, quantity]) =>
    [quantity.toLocaleString('en-PK', { maximumFractionDigits: 10 }), unit].filter(Boolean).join(' ')
  );
  const summary = [
    ['Total Items', String(items.length)],
    ['Total Received', received.join(', ') || '0'],
    ...Array.from(totals, ([code, { minorUnits, decimals }]) => [
      'Total Value',
      `${code} ${formatAmount(minorUnits / 10 ** decimals, decimals)}`,
    ]),
  ];
  if (!totals.size) summary.push(['Total Value', `${defaultCurrency.code} ${formatAmount(0, defaultCurrency.decimalPlaces ?? 2)}`]);

  return {
    table: {
      head: [['#', 'Description', 'SKU', 'Unit', 'Ordered', 'Received', 'Remaining', 'Unit Price', 'Line Total', 'Currency']],
      body,
      columnStyles: {
        0: { cellWidth: 8 },
        4: { halign: 'right' as const },
        5: { halign: 'right' as const },
        6: { halign: 'right' as const },
        7: { halign: 'right' as const },
        8: { halign: 'right' as const },
      },
    },
    summary,
    currency: '',
  };
}

function purchaseAmounts(document: Exclude<PurchaseDocument, { kind: 'receipt' }>) {
  const data = document.data;
  const invoice = document.kind === 'invoice' ? document.data : undefined;
  const order = document.kind === 'order' ? document.data : undefined;
  const currency = data.currency?.code || 'PKR';
  const decimals = data.currency?.decimalPlaces ?? 2;
  const amount = (value?: number) => formatAmount(value, decimals);
  const lines = (data.items || []).map((item, index) => {
    const quantity = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const value = quantity * price * (1 - (Number(item.discount) || 0) / 100);
    const rate = Number(item.taxRate) || 0;
    const tax = item.taxAmount == null ? value * rate / 100 : Number(item.taxAmount);
    return [
      String(index + 1), description(item), item.hsCode || item.product?.hsCode || '',
      String(quantity), amount(price), amount(value), `${rate}%`, amount(tax),
      amount(item.lineTotal ?? value + tax),
    ];
  });
  const adjustments: Array<[string, number | undefined]> = [
    ['Discount', order?.totalDiscount ?? invoice?.discountTotal],
    ['Tax', order?.totalTax ?? invoice?.taxTotal],
    ['Shipping', invoice?.shippingCharges],
    ['Other Charges', invoice?.otherCharges],
    ['Round Off', invoice?.roundOff],
  ];
  const summary = [
    ['Subtotal', amount(data.subtotal)],
    ...adjustments.filter(([, value]) => Number(value) !== 0 && value != null)
      .map(([label, value]) => [label, amount(value)]),
    ['Grand Total', amount(data.grandTotal)],
  ];
  if (invoice) summary.push(['Paid', amount(invoice.paidAmount)], ['Balance', amount(invoice.outstanding)]);

  return {
    table: {
      head: [['#', 'Description', 'HS Code', 'Qty', 'Price', 'Value', 'Rate %', 'Tax Amount', 'Line Total']],
      body: lines,
      columnStyles: {
        0: { cellWidth: 8 },
        3: { halign: 'right' as const },
        4: { halign: 'right' as const },
        5: { halign: 'right' as const },
        6: { halign: 'right' as const },
        7: { halign: 'right' as const },
        8: { halign: 'right' as const },
      },
    },
    summary,
    currency,
  };
}

export function purchasePdfFilename(document: PurchaseDocument) {
  const title = document.kind === 'receipt' ? 'GRN' : DOCUMENT_FORMAT[document.kind].title.replaceAll(' ', '_');
  return `${title}_${documentDetails(document).number || 'document'}.pdf`;
}

export async function generatePurchaseDocumentPdf(
  document: PurchaseDocument,
  company?: CompanyInfo,
  previewSettings?: PurchasePrintSettings
) {
  const settings = previewSettings ?? await loadPurchasePrintSettingsForPrint();
  const format = DOCUMENT_FORMAT[document.kind];
  const details = documentDetails(document);
  const data = document.data;
  const supplier = data.supplier;
  const amounts = document.kind === 'receipt'
    ? receiptAmounts(document.data)
    : purchaseAmounts(document);
  const references = details.references.flatMap(([label, value]) => label && value ? [[label, value]] : []);
  if (amounts.currency) references.push(['Currency', amounts.currency]);

  return generateSalesTaxInvoicePdf({
    documentTitle: format.title,
    documentNumberLabel: format.numberLabel,
    invoiceNumber: details.number,
    invoiceDate: details.date,
    supplier: {
      name: data.supplierName || supplier?.name || 'Supplier',
      address: resolveSupplierPrintAddress(data),
      phone: data.supplierPhone || supplier?.phone || undefined,
      strn: supplier?.gstNumber || undefined,
      ntn: supplier?.taxId || (document.kind === 'invoice' ? document.data.supplierTaxNumber || undefined : undefined),
    },
    billTo: {
      name: settings.companyName || company?.name || 'Company',
      address: settings.companyAddress || formatPartyAddress(company?.address),
      phone: settings.companyPhone || company?.phone,
      strn: settings.strn,
      ntn: settings.ntn,
    },
    items: [],
    comments: [
      sanitizeInvoiceNotes(data.notes),
      details.terms ? `Terms & Conditions: ${details.terms}` : '',
    ].filter(Boolean).join('\n'),
    logo: settings.showLogo ? settings.logo || (!settings.id ? company?.logo : undefined) : undefined,
    signature: settings.showSignature ? settings.signature : undefined,
    purchase: {
      buyerLabel: format.buyerLabel,
      references,
      table: amounts.table,
      summary: amounts.summary,
      showLogo: settings.showLogo,
      showSignature: settings.showSignature,
      showPageNumbers: settings.showPageNumbers,
      footerText: settings.footerText,
    },
  });
}
