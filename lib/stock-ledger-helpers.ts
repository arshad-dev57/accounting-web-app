/**
 * Shared helpers for Stock Ledger / product stock history (ERP-style).
 */

export type StockMovementLike = {
  id?: string;
  _id?: string;
  productId?: string;
  productName?: string;
  type?: string;
  movementType?: string | null;
  quantity?: number;
  previousStock?: number;
  newStock?: number;
  reason?: string;
  supplierName?: string;
  customerName?: string;
  reference?: string | null;
  purchaseId?: string | null;
  notes?: string | null;
  uom?: string | null;
  unitCost?: number | null;
  totalValue?: number | null;
  movementDate?: string | null;
  createdAt?: string | null;
  product?: { id?: string; name?: string; sku?: string } | null;
};

const OUT_MOVEMENT_TYPES = new Set([
  'SALES_DELIVERY',
  'TRANSFER_OUT',
  'WRITE_OFF',
  'PURCHASE_RETURN',
  'PRODUCTION_CONSUMPTION',
  'STOCK_ISSUE',
  'ADJUSTMENT_OUT',
  'PURCHASE_RECEIPT_REVERSAL',
]);

const IN_MOVEMENT_TYPES = new Set([
  'OPENING_BALANCE',
  'OPENING_ADJUSTMENT',
  'PURCHASE_RECEIPT',
  'SALES_RETURN',
  'TRANSFER_IN',
  'PRODUCTION_RECEIPT',
  'STOCK_RECEIPT',
  'STOCK_TAKE',
  'STOCK_ADJUSTMENT',
]);

/** Human-readable transaction category (Sage / ERPNext style). */
export function movementTypeLabel(m: StockMovementLike): string {
  const mt = String(m.movementType || '').toUpperCase();
  const map: Record<string, string> = {
    OPENING_BALANCE: 'Opening Balance',
    OPENING_ADJUSTMENT: 'Opening Adjustment',
    STOCK_TAKE: 'Stock Take',
    PURCHASE_RECEIPT: 'Purchase Receipt',
    PURCHASE_RETURN: 'Purchase Return',
    PURCHASE_RECEIPT_REVERSAL: 'Purchase Reversal',
    SALES_DELIVERY: 'Sales Delivery',
    SALES_RETURN: 'Sales Return',
    TRANSFER_OUT: 'Transfer Out',
    TRANSFER_IN: 'Transfer In',
    STOCK_ADJUSTMENT: 'Stock Adjustment',
    PRODUCTION_RECEIPT: 'Production Receipt',
    PRODUCTION_CONSUMPTION: 'Production Issue',
    STOCK_ISSUE: 'Internal Issue',
    STOCK_RECEIPT: 'Stock Receipt',
    WRITE_OFF: 'Write-Off',
    ADJUSTMENT_OUT: 'Adjustment Out',
  };
  if (mt && map[mt]) return map[mt];

  const t = String(m.type || '').toLowerCase();
  if (t === 'stock_in' || t.includes('receiving') || t.includes('goods')) return 'Purchase Receipt';
  if (t === 'stock_out' || t === 'delivery') return 'Sales Delivery';
  if (t.includes('transfer')) return 'Warehouse Transfer';
  if (t.includes('write')) return 'Write-Off';
  if (m.reason?.toLowerCase().includes('opening')) return 'Opening Balance';
  return m.type === 'stock_in' ? 'Stock In' : m.type === 'stock_out' ? 'Stock Out' : 'Movement';
}

export function movementDirection(m: StockMovementLike): 'in' | 'out' {
  const mt = String(m.movementType || '').toUpperCase();
  if (OUT_MOVEMENT_TYPES.has(mt)) return 'out';
  if (IN_MOVEMENT_TYPES.has(mt) && mt !== 'STOCK_ADJUSTMENT' && mt !== 'STOCK_TAKE') return 'in';

  const t = String(m.type || '').toLowerCase();
  if (t === 'stock_in' || t.includes('receiving') || t.includes('goods') || t.includes('return in')) {
    return 'in';
  }
  if (t === 'stock_out' || t === 'delivery' || t.includes('write')) return 'out';

  const qty = Number(m.quantity || 0);
  if (qty < 0) return 'out';
  if (qty > 0) return 'in';

  const prev = Number(m.previousStock ?? 0);
  const next = Number(m.newStock ?? 0);
  return next < prev ? 'out' : 'in';
}

export function movementQty(m: StockMovementLike): number {
  return Math.abs(Number(m.quantity || 0));
}

export function movementParticulars(m: StockMovementLike): string {
  const bits = [
    movementTypeLabel(m),
    m.supplierName ? `Supplier: ${m.supplierName}` : '',
    m.customerName ? `Customer: ${m.customerName}` : '',
    m.reason && m.reason !== movementTypeLabel(m) ? m.reason : '',
    m.notes,
  ].filter(Boolean);
  // Deduplicate consecutive same labels
  const seen = new Set<string>();
  const unique = bits.filter((b) => {
    const key = b.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.join(' · ') || movementTypeLabel(m);
}

/** Best-effort deep link to source document list/detail. */
export function movementDocumentHref(m: StockMovementLike): string | null {
  const mt = String(m.movementType || '').toUpperCase();
  const ref = (m.reference || '').trim();
  const type = String(m.type || '').toLowerCase();

  if (mt === 'WRITE_OFF' || type.includes('write')) {
    return '/warehouse/write-offs';
  }
  if (mt.includes('TRANSFER') || type.includes('transfer')) {
    return '/warehouse/transfers';
  }
  if (
    mt === 'PURCHASE_RECEIPT' ||
    mt === 'PURCHASE_RETURN' ||
    type.includes('receiving') ||
    type.includes('goods') ||
    /^grn/i.test(ref)
  ) {
    if (mt === 'PURCHASE_RETURN') return '/purchases/returns';
    return ref
      ? `/purchases/goodsRecieving?search=${encodeURIComponent(ref)}`
      : '/purchases/goodsRecieving';
  }
  if (mt === 'SALES_DELIVERY' || mt === 'SALES_RETURN' || type === 'delivery') {
    if (mt === 'SALES_RETURN') return '/warehouse/returns';
    return ref ? `/sales/deliveries?search=${encodeURIComponent(ref)}` : '/sales/deliveries';
  }
  if (mt.startsWith('PRODUCTION')) {
    return ref
      ? `/manufacturing/production/orders?search=${encodeURIComponent(ref)}`
      : '/manufacturing/production/orders';
  }
  if (m.purchaseId) {
    return `/purchases/invoices/${m.purchaseId}`;
  }
  return null;
}

export function productIdOf(m: StockMovementLike): string {
  return m.productId || m.product?.id || '';
}
