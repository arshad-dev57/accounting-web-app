import type { GRNSource, POSource, PurchaseInvoiceLineDraft } from '../../api/purchaseinvoice/route';

export type InvoiceSource = GRNSource | POSource;
export type InvoiceSourceType = 'grn' | 'po' | 'manual';

export interface LocationOption {
  id: string;
  name: string;
  code?: string;
}

export const PAYMENT_TERM_OPTIONS: Array<{ value: string; days: number | null }> = [
  { value: 'Due on Receipt', days: 0 },
  { value: 'Net 7', days: 7 },
  { value: 'Net 15', days: 15 },
  { value: 'Net 30', days: 30 },
  { value: 'Net 45', days: 45 },
  { value: 'Net 60', days: 60 },
  { value: 'Net 90', days: 90 },
  { value: 'Installment', days: null },
];

export const SHIPPING_METHODS = [
  'Supplier Delivery',
  'Courier',
  'Road Freight',
  'Sea Freight',
  'Air Freight',
  'Self Pickup',
];

export const DELIVERY_TERMS = [
  'Ex-Works (EXW)',
  'Free on Board (FOB)',
  'Cost & Freight (CFR)',
  'CIF',
  'Delivered (DAP / DDP)',
  'Door Delivery',
];

export const todayIso = () => new Date().toISOString().split('T')[0];

export function addDaysToDate(date: string, days: number): string {
  const base = date ? new Date(date) : new Date();
  base.setDate(base.getDate() + days);
  return base.toISOString().split('T')[0];
}

export const toAmount = (value: string | number | undefined | null) => {
  const n = parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : 0;
};

export type NumericDraftValue = number | '';

export function lineNumericValue(value: NumericDraftValue | string | undefined | null): number {
  if (value === '' || value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isNaN(num) ? 0 : num;
}

export function parseNumericDraftInput(raw: string): NumericDraftValue | null {
  if (raw === '') return '';
  const num = parseFloat(raw);
  return Number.isNaN(num) ? null : num;
}

/** Recalculate the derived amounts of a draft line. */
export function recalcLine(line: PurchaseInvoiceLineDraft): PurchaseInvoiceLineDraft {
  const quantity = lineNumericValue(line.quantity);
  const unitPrice = lineNumericValue(line.unitPrice);
  const discount = lineNumericValue(line.discount);
  const taxRate = lineNumericValue(line.taxRate);
  const subtotal = quantity * unitPrice;
  const discountAmount = subtotal * (discount / 100);
  const taxableAmount = subtotal - discountAmount;
  const taxAmount = taxableAmount * (taxRate / 100);
  return {
    ...line,
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    lineTotal: taxableAmount + taxAmount,
  };
}

/** Build editable invoice lines from the selected GRN / PO documents. */
export function buildLineDraftsFromSources(sources: InvoiceSource[]): PurchaseInvoiceLineDraft[] {
  return sources
    .flatMap((source) =>
      (source.items || []).map((item: any) => {
        const receivedQty = Number(item.quantity ?? item.receivingQuantity ?? 0);
        return recalcLine({
          productId: item.productId || '',
          productName: item.productName || '',
          sku: item.sku || '',
          unit: item.unit || item.unitName || undefined,
          purchaseOrderItemId: item.purchaseOrderItemId || null,
          quantity: receivedQty,
          maxQuantity: receivedQty,
          unitPrice: item.unitPrice || item.costPrice || 0,
          discount: item.discount || 0,
          taxRate: item.taxRate || 0,
          totalReceivedOnPoLine: item.totalReceivedOnPoLine,
          totalReturnedOnPoLine: item.totalReturnedOnPoLine,
          previouslyInvoiced: item.previouslyInvoiced,
          subtotal: 0,
          discountAmount: 0,
          taxableAmount: 0,
          taxAmount: 0,
          lineTotal: 0,
          notes: item.notes || '',
        } as PurchaseInvoiceLineDraft);
      })
    );
}

export function sourceDocNumber(source: InvoiceSource, sourceType: InvoiceSourceType) {
  return sourceType === 'grn'
    ? (source as GRNSource).grnNumber
    : (source as POSource).orderNumber;
}

export function sourceDateValue(source: InvoiceSource, sourceType: InvoiceSourceType) {
  return sourceType === 'grn'
    ? (source as GRNSource).receivingDate
    : (source as POSource).orderDate;
}

export function sourceAmount(source: InvoiceSource) {
  if (typeof source.grandTotal === 'number') return source.grandTotal;
  if (typeof source.invoiceSubtotal === 'number') return source.invoiceSubtotal;
  return (source.items || []).reduce((sum, item: any) => {
    const qty = Number(item.quantity ?? item.receivingQuantity ?? 0);
    const price = Number(item.unitPrice ?? 0);
    const discount = Number(item.discount ?? 0);
    const tax = Number(item.taxRate ?? 0);
    return sum + qty * price * (1 - discount / 100) * (1 + tax / 100);
  }, 0);
}

export function sourceItemCount(source: InvoiceSource) {
  return source.itemCount ?? source.items?.length ?? 0;
}

export function sourceQty(source: InvoiceSource) {
  if (typeof source.totalQuantity === 'number') return source.totalQuantity;
  return (source.items || []).reduce(
    (sum, item: any) => sum + Number(item.quantity ?? item.receivingQuantity ?? 0),
    0
  );
}

export function sourceItemPreview(source: InvoiceSource) {
  if (source.itemPreview) return source.itemPreview;
  return (source.items || [])
    .slice(0, 3)
    .map((item: any) => item.productName)
    .filter(Boolean)
    .join(', ');
}
