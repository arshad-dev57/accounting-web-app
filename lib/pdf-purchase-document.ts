import type { GoodsReceivingModel } from '../app/api/goodsrecieving/route';
import type { PurchaseInvoiceModel } from '../app/api/purchaseinvoice/route';
import type { PurchaseReturnModel } from '../app/api/purchasereturns/route';
import type { PurchaseOrderModel } from '../app/api/purchaseorder/route';
import type { CompanyInfo } from './pdf-generator';
import { formatPartyAddress, resolveSupplierPrintAddress, sanitizeInvoiceNotes } from './pdf-generator';
import { generateCommercialReportLayout } from './pdf-commercial-report';
import { generateSalesTaxInvoicePdf } from './pdf-sales-tax-invoice';
import { loadPurchasePrintSettingsForPrint, type PurchasePrintLayout, type PurchasePrintSettings } from './purchase-print-settings';

export type PurchaseDocument =
  | { kind: 'order'; data: PurchaseOrderModel }
  | { kind: 'receipt'; data: GoodsReceivingModel }
  | { kind: 'invoice'; data: PurchaseInvoiceModel }
  | { kind: 'return'; data: PurchaseReturnModel };

const DOCUMENT_FORMAT = {
  order: { title: 'Purchase Order', numberLabel: 'PO No', buyerLabel: 'BUYER' },
  receipt: { title: 'Goods Receiving Note', numberLabel: 'GRN No', buyerLabel: 'RECEIVED BY' },
  invoice: { title: 'Purchase Invoice', numberLabel: 'Invoice No', buyerLabel: 'BILL TO' },
  return: { title: 'Purchase Return', numberLabel: 'Return No', buyerLabel: 'RETURNED BY' },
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

function reportDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function joinNumbers(...values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const numbers: string[] = [];
  for (const value of values) {
    for (const part of String(value || '').split(/[,;\n]+/)) {
      const number = part.trim();
      const key = number.toLowerCase();
      if (!number || seen.has(key)) continue;
      seen.add(key);
      numbers.push(number);
    }
  }
  return numbers.join(', ');
}

function invoiceLinkNumbers(invoice: PurchaseInvoiceModel) {
  const sources = invoice.sources || [];
  const ofType = (type: string) => sources
    .filter((source) => source.sourceType.toUpperCase() === type)
    .map((source) => source.sourceNumber);
  return {
    po: joinNumbers(
      ...ofType('PO'),
      ...sources.map((source) => source.purchaseOrder?.orderNumber),
      ...sources.map((source) => source.goodsReceiving?.purchaseOrderNumbers),
      ...sources.map((source) => source.goodsReceiving?.purchaseOrderNumber),
      invoice.purchaseOrderNumber,
      invoice.purchaseOrder?.orderNumber,
      invoice.goodsReceiving?.purchaseOrderNumbers,
      invoice.goodsReceiving?.purchaseOrderNumber,
    ),
    grn: joinNumbers(
      ...ofType('GRN'),
      ...sources.map((source) => source.goodsReceiving?.grnNumber),
      invoice.grnNumber,
      invoice.goodsReceiving?.grnNumber,
    ),
  };
}

function receiptPoNumber(receipt: GoodsReceivingModel) {
  return joinNumbers(
    receipt.purchaseOrderNumbers,
    receipt.purchaseOrderNumber,
    receipt.purchaseOrder?.orderNumber,
    ...(receipt.purchaseOrders || []).map((order) => order.purchaseOrderNumber),
    ...(receipt.items || []).map((item) => item.purchaseOrderNumber),
  );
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
        ['PO No', receiptPoNumber(receipt)],
        ['Received By', receipt.receivedBy],
        ['Status', receipt.status],
      ],
      terms: '',
    };
  }
  if (document.kind === 'return') {
    const returned = document.data;
    return {
      number: returned.returnNumber,
      date: returned.returnDate,
      references: [
        ['GRN No', returned.grnNumber],
        ['Invoice No', returned.purchaseInvoiceNumber],
        ['Return Reason', returned.returnReason],
        ['Status', returned.status],
      ],
      terms: '',
    };
  }
  const invoice = document.data;
  const links = invoiceLinkNumbers(invoice);
  return {
    number: invoice.invoiceNumber,
    date: invoice.invoiceDate,
    references: [
      ['PO No', links.po],
      ['GRN No', links.grn],
      ['Supplier Invoice No', invoice.supplierInvoiceNo],
      ['Supplier Invoice Date', displayDate(invoice.supplierInvoiceDate)],
      ['Due Date', displayDate(invoice.dueDate)],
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
    commercialItems: undefined,
  };
}

function purchaseAmounts(document: Extract<PurchaseDocument, { kind: 'order' | 'invoice' }>) {
  const data = document.data;
  const invoice = document.kind === 'invoice' ? document.data : undefined;
  const order = document.kind === 'order' ? document.data : undefined;
  const currency = data.currency?.code || 'PKR';
  const decimals = data.currency?.decimalPlaces ?? 2;
  const amount = (value?: number) => formatAmount(value, decimals);
  const items = (data.items || []).map((item, index) => {
    const quantity = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const value = quantity * price * (1 - (Number(item.discount) || 0) / 100);
    const rate = Number(item.taxRate) || 0;
    const tax = item.taxAmount == null ? value * rate / 100 : Number(item.taxAmount);
    return {
      number: String(index + 1),
      sku: item.sku || item.product?.sku || '',
      name: description(item),
      hsCode: item.hsCode || item.product?.hsCode || '',
      quantity: String(quantity),
      unit: item.product?.stockUnitName || '',
      price: amount(price),
      value: amount(value),
      rate: `${rate}%`,
      tax: amount(tax),
      total: amount(item.lineTotal ?? value + tax),
    };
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
      body: items.map((item) => [
        item.number, item.name, item.hsCode, item.quantity, item.price,
        item.value, item.rate, item.tax, item.total,
      ]),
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
    commercialItems: items,
  };
}

function returnAmounts(data: PurchaseReturnModel) {
  const currency = data.currency?.code || 'PKR';
  const decimals = data.currency?.decimalPlaces ?? 2;
  return {
    table: {
      head: [['#', 'Material', 'Description', 'Returned', 'Unit', 'Unit Price', 'Amount', 'Condition']],
      body: (data.items || []).map((item, index) => [
        String(index + 1),
        item.sku || '',
        [description(item), item.returnReason, sanitizeInvoiceNotes(item.notes)].filter(Boolean).join('\n'),
        String(item.returnQuantity),
        item.product?.stockUnitName || '',
        formatAmount(item.unitPrice, decimals),
        formatAmount(item.lineTotal ?? item.unitPrice * item.returnQuantity, decimals),
        item.condition || '',
      ]),
      columnStyles: {
        0: { cellWidth: 8 },
        3: { halign: 'right' as const },
        5: { halign: 'right' as const },
        6: { halign: 'right' as const },
      },
    },
    summary: [
      ['Total Returned', String(data.totalReturnQty ?? data.items?.reduce((sum, item) => sum + item.returnQuantity, 0) ?? 0)],
      ['Total Return Value', formatAmount(data.grandTotal ?? data.returnAmount, decimals)],
    ],
    currency,
    commercialItems: undefined,
  };
}

function commercialReportTable(
  layout: Exclude<PurchasePrintLayout, 'purchase'>,
  items: ReturnType<typeof purchaseAmounts>['commercialItems'],
  order: PurchaseOrderModel | undefined
) {
  const procurement = layout === 'procurement';
  const confirmation = layout === 'confirmation';
  const expectedDate = reportDate(order?.expectedDeliveryDate);
  const base = procurement
    ? ['Item', 'Material', 'Description', 'Quantity', ...(order ? ['Delivery Date'] : []), 'Unit Price']
    : confirmation
      ? ['Item Number', 'Description', 'Quantity', 'Unit', 'Unit Price']
      : ['Line', 'Item / Description', 'UOM', 'Quantity', 'Price'];
  const heads = [...base, ...(order ? [] : ['Tax']), 'Amount'];
  return {
    head: [heads],
    body: items.map((item) => {
      const name = [item.name, item.hsCode ? `HS ${item.hsCode}` : ''].filter(Boolean).join('\n');
      const columns = procurement
        ? [String(Number(item.number) * 10).padStart(5, '0'), item.sku, name,
          [item.quantity, item.unit].filter(Boolean).join(' '), ...(order ? [expectedDate] : []), item.price]
        : confirmation
          ? [item.sku || item.number, name, item.quantity, item.unit, item.price]
          : [item.number, [item.sku, name].filter(Boolean).join(' / '), item.unit, item.quantity, item.price];
      return [...columns, ...(order ? [] : [item.tax]), item.total];
    }),
    columnStyles: Object.fromEntries(heads.flatMap((heading, index) =>
      ['Quantity', 'Unit Price', 'Price', 'Tax', 'Amount'].includes(heading)
        ? [[index, { halign: 'right' as const }]] : [])),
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
  const order = document.kind === 'order' ? document.data : undefined;
  const invoice = document.kind === 'invoice' ? document.data : undefined;
  const receipt = document.kind === 'receipt' ? document.data : undefined;
  const amounts = document.kind === 'receipt' ? receiptAmounts(document.data)
    : document.kind === 'return' ? returnAmounts(document.data) : purchaseAmounts(document);
  const references = details.references.flatMap(([label, value]): Array<[string, string]> =>
    label && value ? [[label, value]] : []);
  const headerLines = references.filter(([label]) => label === 'PO No' || label === 'GRN No');
  const seller = {
    name: data.supplierName || supplier?.name || 'Supplier',
    address: resolveSupplierPrintAddress(data),
    phone: ('supplierPhone' in data ? data.supplierPhone : undefined) || supplier?.phone || undefined,
    strn: supplier?.gstNumber || undefined,
    ntn: supplier?.taxId || invoice?.supplierTaxNumber || undefined,
  };
  const buyer = {
    name: settings.companyName || company?.name || 'Company',
    address: settings.companyAddress || formatPartyAddress(company?.address),
    phone: settings.companyPhone || company?.phone,
    strn: settings.strn,
    ntn: settings.ntn,
  };
  const comments = [
    sanitizeInvoiceNotes(data.notes),
    details.terms ? `Terms & Conditions: ${details.terms}` : '',
  ].filter(Boolean).join('\n');
  const logo = settings.showLogo ? settings.logo || (!settings.id ? company?.logo : undefined) : undefined;
  const signature = settings.showSignature ? settings.signature : undefined;

  if (settings.layout !== 'purchase') {
    const layout = settings.layout;
    const address = 'location' in data ? data.location : undefined;
    const warehouse = address || receipt?.purchaseOrder?.location;
    const delivery = invoice?.deliveryAddress || [warehouse?.name, warehouse?.address].filter(Boolean).join('\n');
    const billTo = invoice?.billingAddress || [buyer.name, buyer.address].filter(Boolean).join('\n');
    const creator = 'creator' in data ? data.creator : undefined;
    const buyerName = [creator?.firstName, creator?.lastName].filter(Boolean).join(' ');
    const paymentTerms = invoice?.paymentTerms || order?.supplier?.paymentTerms || '';
    const deliveryDate = reportDate(order?.expectedDeliveryDate);
    const terms: Array<[string, string]> = [];
    if (layout === 'grid' && buyerName) terms.push(['Buyer', buyerName]);
    if (paymentTerms) terms.push(['Payment Terms', paymentTerms]);
    if (deliveryDate && layout !== 'grid') terms.push(['Requested Delivery', deliveryDate]);
    if (amounts.currency) terms.push(['Currency', amounts.currency]);
    const status = references.find(([label]) => label === 'Status')?.[1];
    const confirmedOrder = order && ['Approved', 'Received', 'Confirmed'].includes(status || '');
    const metadata: Array<[string, string]> = [
      ['Supplier ID', supplier?.code || ''],
      ...(buyerName && layout !== 'grid' ? [['Buyer', buyerName] as const] : []),
      ...references.filter(([label]) => !['Payment Terms', 'Expected Delivery', 'Deliver To'].includes(label))
        .filter(([label]) => layout !== 'confirmation' || label !== 'Status' || Boolean(confirmedOrder)),
    ].map(([label, value]) => [label, value]);

    const totalIndex = amounts.summary.findIndex(([label]) =>
      ['Grand Total', 'Total Return Value', 'Total Value'].includes(label));
    const total = amounts.summary[totalIndex];
    const hasSeveralTotals = receipt && amounts.summary.filter(([label]) => label === 'Total Value').length > 1;
    const totalLabel = hasSeveralTotals ? 'Total Received' : order ? 'Total Ordered' : total?.[0] || 'Total';
    const totalValue = hasSeveralTotals ? amounts.summary[1][1]
      : [amounts.currency, total?.[1]].filter(Boolean).join(' ');

    return generateCommercialReportLayout(layout, {
      title: format.title,
      number: [format.numberLabel, details.number],
      date: [order ? 'Order Date' : receipt ? 'Receipt Date' : invoice ? 'Invoice Date' : 'Return Date', reportDate(details.date)],
      status: layout === 'confirmation' && confirmedOrder
        ? 'Confirmation' : status,
      company: buyer.name,
      companyAddress: buyer.address,
      supplier: seller.name,
      supplierDetails: [
        seller.address, seller.phone, seller.strn && `STRN ${seller.strn}`, seller.ntn && `NTN ${seller.ntn}`,
      ].filter(Boolean).join('\n'),
      shipTo: document.kind === 'return'
        ? ['Return To', [seller.name, seller.address].filter(Boolean).join('\n')]
        : [layout === 'confirmation' ? 'Delivery address' : 'Ship-to Address',
          delivery || [buyer.name, buyer.address].filter(Boolean).join('\n')],
      billTo,
      metadata,
      links: headerLines,
      terms,
      schedule: deliveryDate ? ['Delivery Schedule', deliveryDate] : undefined,
      table: amounts.commercialItems ? commercialReportTable(layout, amounts.commercialItems, order) : amounts.table,
      totals: amounts.summary.filter(([label, value], index) =>
        index !== (hasSeveralTotals ? 1 : totalIndex) &&
        !(layout !== 'confirmation' && order && label === 'Subtotal' && value === total?.[1])),
      totalLabel,
      totalValue,
      noteLabel: layout === 'procurement' && order ? 'Delivery Instructions' : order ? 'Note to Supplier' : 'Notes',
      notes: comments,
      logo,
      signature,
      showSignature: settings.showSignature,
      showPageNumbers: settings.showPageNumbers,
      footerText: settings.footerText,
    });
  }

  if (amounts.currency) references.push(['Currency', amounts.currency]);
  return generateSalesTaxInvoicePdf({
    documentTitle: format.title,
    documentNumberLabel: format.numberLabel,
    invoiceNumber: details.number,
    invoiceDate: details.date,
    supplier: seller,
    billTo: buyer,
    items: [],
    comments,
    logo,
    signature,
    purchase: {
      buyerLabel: format.buyerLabel,
      references,
      headerLines,
      table: amounts.table,
      summary: amounts.summary,
      showLogo: settings.showLogo,
      showSignature: settings.showSignature,
      showPageNumbers: settings.showPageNumbers,
      footerText: settings.footerText,
    },
  });
}
