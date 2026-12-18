// lib/api/stock.ts
import { apiClient } from '../../lib/api-client';

export interface StockMovement {
  id?: string;
  _id?: string;
  productId: string;
  productName: string;
  type: 'stock_in' | 'stock_out' | string;
  /** Canonical ERP movement: OPENING_BALANCE, PURCHASE_RECEIPT, SALES_DELIVERY, etc. */
  movementType?: string | null;
  quantity: number;
  previousStock: number;
  newStock: number;
  stockType?: 'bulk' | 'box';
  stockDetails?: {
    boxCount?: number;
    piecesPerBox?: number;
    totalPieces?: number;
    quantityAdded?: number;
  };
  reason?: string;
  supplierId?: string;
  supplierName?: string;
  customerName?: string;
  reference?: string;
  purchaseId?: string | null;
  importBatchId?: string | null;
  status: 'Completed' | 'Pending' | 'Cancelled';
  notes?: string;
  batchNumber?: string;
  locationId?: string;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  unitCost?: number;
  totalValue?: number;
  uom?: string;
  movementDate?: string;
  createdBy?: {
    name: string;
    email: string;
  };
  createdAt?: string;
  updatedAt?: string;
  product?: { id?: string; name?: string; sku?: string };
}

export interface StockMovementResponse {
  success: boolean;
  data: StockMovement[];
  summary?: {
    totalIn: number;
    totalOut: number;
    total: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export type StockLedgerMovement = StockMovement & {
  sku?: string;
  qtyIn: number;
  qtyOut: number;
  balance: number;
  transactionRate: number | null;
  valueChange: number | null;
  balanceValue: number | null;
  sourceCost: boolean;
  sourceDocumentMissing: boolean;
};

export type StockLedgerQuery = {
  productId: string;
  locationId: string;
  startDate: string;
  endDate: string;
  voucher: string;
  costing: 'posted' | 'fifo';
};

export type StockLedgerResponse = {
  data: StockLedgerMovement[];
  product: { id: string; name: string; sku?: string; stockUnitName?: string } | null;
  pagination: StockMovementResponse['pagination'];
  summary: {
    openingBalance: number | null;
    closingBalance: number | null;
    totalIn: number | null;
    totalOut: number | null;
    openingValue: number | null;
    closingValue: number | null;
    incompleteCost: boolean;
    liveFifo: boolean;
    inferredOpening: boolean;
    reconciliation: { onHand: number; difference: number } | null;
  };
};

export const stockService = {
  getLedger: async (
    filters: StockLedgerQuery,
    options: { page: number; limit: number } | { export: 'all' }
  ): Promise<StockLedgerResponse> => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, ...options })) {
      if (value) query.set(key, String(value));
    }
    const response = await apiClient.get(`/api/warehouse/stock/ledger?${query}`);
    if (!response.success) throw new Error(response.message || 'Failed to load stock ledger');
    return response.data;
  },

  // ─── Get all stock movements ─────────────────────────────────
  getMovements: async (params?: {
    page?: number;
    limit?: number;
    type?: 'all' | 'in' | 'out';
    search?: string;
    locationId?: string;
    productId?: string;
    startDate?: string;
    endDate?: string;
    order?: 'asc' | 'desc';
  }): Promise<StockMovementResponse> => {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.type && params.type !== 'all') {
      query.append('type', params.type === 'in' ? 'stock_in' : 'stock_out');
    }
    if (params?.search) query.append('search', params.search);
    if (params?.locationId) query.append('locationId', params.locationId);
    if (params?.productId) query.append('productId', params.productId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.order) query.append('order', params.order);

    // ✅ Correct path: /api/warehouse/stock/movements
    const url = `/api/warehouse/stock/movements${query.toString() ? `?${query.toString()}` : ''}`;
    const response = await apiClient.get(url);
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch stock movements');
    }
    return response.data;
  },

  // ─── Get today's movements ──────────────────────────────────
  getTodayMovements: async (type?: 'all' | 'in' | 'out'): Promise<StockMovementResponse> => {
    const query = new URLSearchParams();
    if (type && type !== 'all') query.append('type', type);
    // ✅ Correct path: /api/warehouse/stock/movements/today
    const url = `/api/warehouse/stock/movements/today${query.toString() ? `?${query.toString()}` : ''}`;
    const response = await apiClient.get(url);
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch today\'s movements');
    }
    return response.data;
  },

  // ─── Get product history ────────────────────────────────────
  getProductHistory: async (
    productId: string,
    params?: {
      page?: number;
      limit?: number;
      startDate?: string;
      endDate?: string;
      locationId?: string;
      order?: 'asc' | 'desc';
    }
  ): Promise<StockMovementResponse & { product?: { id: string; name: string; sku?: string; currentStock?: number; stockUnitName?: string } }> => {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.locationId) query.append('locationId', params.locationId);
    if (params?.order) query.append('order', params.order);
    // ✅ Correct path: /api/warehouse/stock/history/:productId
    const url = `/api/warehouse/stock/history/${productId}${query.toString() ? `?${query.toString()}` : ''}`;
    const response = await apiClient.get(url);
    if (!response.success) {
      throw new Error(response.message || 'Failed to fetch product history');
    }
    return response.data;
  },

  // ─── Reason catalog ────────────────────────────────────────
  getReasons: async (): Promise<{
    stockIn: Array<{ value: string; label: string; requiresSupplier?: boolean; requiresBankAccount?: boolean }>;
    stockOut: Array<{ value: string; label: string }>;
  }> => {
    const response = await apiClient.get('/api/warehouse/stock/reasons');
    if (!response.success) {
      throw new Error(response.message || 'Failed to load stock reasons');
    }
    return response.data?.data || response.data;
  },

  // ─── Add Stock (Stock In) ──────────────────────────────────
  addStock: async (data: {
    productId: string;
    stockType: 'bulk' | 'box';
    quantity: number;
    boxCount?: number;
    piecesPerBox?: number;
    supplierId?: string;
    supplierName?: string;
    stockSourceReason: string;
    unitCost?: number;
    bankAccountId?: string;
    reference?: string;
    notes?: string;
    locationId?: string;
    unitName?: string;
    productUnitId?: string;
    conversionFactor?: number;
    batchNumber?: string;
    expiryDate?: string;
    manufacturingDate?: string;
    serialNumber?: string;
    movementDate?: string;
    idempotencyKey?: string;
  }): Promise<StockMovement> => {
    // ✅ Correct path: /api/warehouse/stock/in
    const response = await apiClient.post('/api/warehouse/stock/in', data);
    if (!response.success) {
      throw new Error(response.message || 'Failed to add stock');
    }
    return response.data;
  },

  // ─── Remove Stock (Stock Out) ──────────────────────────────
  removeStock: async (data: {
    productId: string;
    quantity: number;
    stockOutReason: string;
    customerName?: string;
    reference?: string;
    notes?: string;
    unitCost?: number;
    locationId?: string;
    batchNumber?: string;
    serialNumber?: string;
    movementDate?: string;
  }): Promise<StockMovement> => {
    // ✅ Correct path: /api/warehouse/stock/out
    const response = await apiClient.post('/api/warehouse/stock/out', data);
    if (!response.success) {
      throw new Error(response.message || 'Failed to remove stock');
    }
    return response.data;
  },

  // ─── Update stock movement ──────────────────────────────────
  updateMovement: async (id: string, data: { status?: string; notes?: string }): Promise<StockMovement> => {
    // ✅ Correct path: /api/warehouse/stock/:id
    const response = await apiClient.put(`/api/warehouse/stock/${id}`, data);
    if (!response.success) {
      throw new Error(response.message || 'Failed to update stock movement');
    }
    return response.data;
  },

  // ─── Delete stock movement ──────────────────────────────────
  deleteMovement: async (id: string): Promise<void> => {
    // ✅ Correct path: /api/warehouse/stock/:id
    const response = await apiClient.delete(`/api/warehouse/stock/${id}`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to delete stock movement');
    }
  },
};