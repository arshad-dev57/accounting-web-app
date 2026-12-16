import { apiClient } from '@/lib/api-client';

// ─── TYPES ─────────────────────────────────────────────────────

export interface PurchaseInvoiceModel {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  supplierEmail?: string;
  supplierPhone?: string;
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string | null;
  /** Source = from GRN / PO, Manual = supplier + items entered directly */
  invoiceType?: 'Source' | 'Manual' | string;
  supplierAddress?: string | null;
  supplierTaxNumber?: string | null;
  referenceNo?: string | null;
  billingAddress?: string | null;
  deliveryAddress?: string | null;
  shippingMethod?: string | null;
  deliveryTerms?: string | null;
  shippingCharges?: number;
  otherCharges?: number;
  roundOff?: number;
  termsConditions?: string | null;
  internalNotes?: string | null;
  locationId?: string | null;
  location?: { id: string; name: string; code?: string | null; address?: string | null } | null;
  isInstallmentPurchase?: boolean;
  downPaymentAmount?: number;
  installmentCount?: number | null;
  installmentFrequency?: string | null;
  installmentAmount?: number | null;
  installmentSchedules?: any[];
  supplier?: {
    id: string;
    name: string;
    companyName?: string | null;
    contactPerson?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    gstNumber?: string | null;
    taxId?: string | null;
    phone?: string | null;
    email?: string | null;
    code?: string | null;
  } | null;
  purchaseOrderId?: string;
  purchaseOrderNumber?: string;
  purchaseOrder?: { orderNumber?: string | null } | null;
  goodsReceivingId?: string;
  grnNumber?: string;
  goodsReceiving?: {
    grnNumber?: string | null;
    purchaseOrderNumber?: string | null;
    purchaseOrderNumbers?: string | null;
  } | null;
  sourceSummary?: string;
  sources?: Array<{
    id: string;
    sourceType: string;
    sourceNumber: string;
    goodsReceivingId?: string;
    purchaseOrderId?: string;
    purchaseOrder?: { orderNumber?: string | null } | null;
    goodsReceiving?: {
      grnNumber?: string | null;
      purchaseOrderNumber?: string | null;
      purchaseOrderNumbers?: string | null;
    } | null;
  }>;
  invoiceDate: string;
  dueDate: string;
  paymentTerms: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  outstanding: number;
  currencyId?: string | null;
  currency?: {
    id: string;
    code: string;
    name: string;
    symbol: string;
    decimalPlaces?: number;
  } | null;
  baseCurrencyId?: string | null;
  baseCurrency?: {
    id: string;
    code: string;
    name: string;
    symbol: string;
    decimalPlaces?: number;
  } | null;
  exchangeRate?: number | string;
  exchangeRateDate?: string | null;
  foreignAmount?: number | string | null;
  baseAmount?: number | string | null;
  invoiceStatus: 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Cancelled';
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid';
  notes?: string;
  postedAt?: string;
  paidAt?: string;
  cancelledAt?: string;
  accountsPayableId?: string;
  journalEntryId?: string;
  inventoryAccountId?: string;
  apAccountId?: string;
  createdBy: string;
  creator?: { firstName?: string; lastName?: string } | null;
  updatedBy?: string;
  isActive: boolean;
  isDeleted: boolean;
  userId?: string;
  createdAt: string;
  updatedAt: string;
  items: PurchaseInvoiceItemModel[];
  journalEntry?: JournalEntry;
  accountsPayable?: AccountsPayable;
  canPost?: boolean;
  canEdit?: boolean;
  canCancel?: boolean;
  canDelete?: boolean;
  totalItems: number;
  totalQuantity: number;
  isOverdue: boolean;
  paidPercentage: number;
}

export interface PurchaseInvoiceItemModel {
  id: string;
  invoiceId: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  hsCode?: string | null;
  product?: { name?: string; sku?: string; hsCode?: string | null; stockUnitName?: string } | null;
  taxAmount: number;
  lineTotal: number;
  notes?: string;
}

export interface PurchaseInvoiceLineDraft {
  productId: string;
  productName: string;
  sku: string;
  /** Stock unit label (manual invoices) */
  unit?: string;
  purchaseOrderItemId?: string | null;
  totalReceivedOnPoLine?: number;
  totalReturnedOnPoLine?: number;
  previouslyInvoiced?: number;
  quantity: number | '';
  maxQuantity?: number;
  unitPrice: number | '';
  discount: number | '';
  taxRate: number;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
  notes?: string;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  date: string;
  description: string;
  reference: string;
  status: string;
  createdBy: string;
  postedBy?: string;
  postedAt?: string;
  userId?: string;
  createdAt: string;
  updatedAt: string;
  lines: JournalLine[];
}

export interface JournalLine {
  id: string;
  journalId: string;
  accountId: string;
  accountName: string;
  accountCode: string;
  isReconciled: boolean;
  debit: number;
  credit: number;
}

export interface AccountsPayable {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  amount: number;
  paidAmount: number;
  outstanding: number;
  dueDate: string;
  status: string;
  notes?: string;
  accountId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GRNSource {
  id: string;
  goodsReceivingIds?: string[];
  grnNumber: string;
  grnNumbers?: string;
  grnCount?: number;
  isConsolidated?: boolean;
  purchaseOrderId?: string;
  purchaseOrderNumber?: string;
  supplierId: string;
  supplierName: string;
  supplierEmail?: string;
  supplierPhone?: string;
  supplierAddress?: string;
  receivingDate: string;
  status: string;
  locationId?: string;
  locationName?: string;
  locationCode?: string;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity?: number;
    receivingQuantity: number;
    unitPrice: number;
    discount?: number;
    taxRate: number;
    notes?: string;
  }>;
  hasInvoice?: boolean;
  invoiceCount?: number;
  hasReceivedItems?: boolean;
  totalQuantity?: number;
  invoiceSubtotal?: number;
  totalDiscount?: number;
  totalTax?: number;
  grandTotal?: number;
  currencyId?: string | null;
  currency?: {
    id: string;
    code: string;
    name: string;
    symbol: string;
  } | null;
  exchangeRate?: number | string;
  exchangeRateDate?: string | null;
  foreignAmount?: number | string | null;
  baseAmount?: number | string | null;
  itemCount?: number;
  itemPreview?: string;
}

export interface POSource {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  supplierEmail?: string;
  supplierPhone?: string;
  supplierAddress?: string;
  orderDate: string;
  expectedDeliveryDate?: string;
  status: string;
  locationId?: string;
  locationName?: string;
  locationCode?: string;
  subtotal?: number;
  totalDiscount?: number;
  totalTax?: number;
  grandTotal?: number;
  notes?: string;
  currencyId?: string | null;
  currency?: {
    id: string;
    code: string;
    name: string;
    symbol: string;
  } | null;
  exchangeRate?: number | string;
  exchangeRateDate?: string | null;
  foreignAmount?: number | string | null;
  baseAmount?: number | string | null;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
    taxRate: number;
    notes?: string;
  }>;
  hasInvoice?: boolean;
  invoiceCount?: number;
  hasReceivedItems?: boolean;
  totalQuantity?: number;
  invoiceSubtotal?: number;
  itemCount?: number;
  itemPreview?: string;
}

export interface PurchaseInvoiceStats {
  todayCount: number;
  todayAmount: number;
  monthCount: number;
  monthAmount: number;
  draft: number;
  posted: number;
  partiallyPaid: number;
  paid: number;
  cancelled: number;
  totalOutstanding: number;
}

export interface PurchaseInvoiceListResponse {
  success: boolean;
  data: PurchaseInvoiceModel[];
  stats: PurchaseInvoiceStats;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/** Professional header details + extra charges, accepted by every create route. */
export interface InvoiceExtraFields {
  supplierInvoiceDate?: string;
  supplierAddress?: string;
  supplierTaxNumber?: string;
  referenceNo?: string;
  billingAddress?: string;
  deliveryAddress?: string;
  shippingMethod?: string;
  deliveryTerms?: string;
  shippingCharges?: number;
  otherCharges?: number;
  roundOff?: number;
  termsConditions?: string;
  internalNotes?: string;
  locationId?: string;
  /** Save as an editable Draft instead of posting immediately */
  saveAsDraft?: boolean;
}

export interface CreateInvoiceRequest extends InvoiceExtraFields {
  goodsReceivingId?: string;
  purchaseOrderId?: string;
  goodsReceivingIds?: string[];
  purchaseOrderIds?: string[];
  items?: PurchaseInvoiceLineDraft[];
  supplierInvoiceNo?: string;
  invoiceDate: string;
  dueDate: string;
  paymentTerms?: string;
  notes?: string;
  currencyId?: string;
  exchangeRate?: number;
  exchangeRateDate?: string;
  isInstallmentPurchase?: boolean;
  downPaymentAmount?: number;
  installmentCount?: number;
  installmentFrequency?: string;
}

export interface CreateManualInvoiceRequest extends InvoiceExtraFields {
  supplierId: string;
  items: Array<{
    productId: string;
    productName?: string;
    sku?: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
    taxRate?: number;
    notes?: string;
  }>;
  supplierInvoiceNo?: string;
  invoiceDate: string;
  dueDate: string;
  paymentTerms?: string;
  notes?: string;
  currencyId?: string;
  exchangeRate?: number;
  exchangeRateDate?: string;
  isInstallmentPurchase?: boolean;
  downPaymentAmount?: number;
  installmentCount?: number;
  installmentFrequency?: string;
}


export const purchaseInvoiceService = {
  getInvoices: async (params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    paymentStatus?: string;
    fromDate?: string;
    toDate?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  } = {}): Promise<PurchaseInvoiceListResponse> => {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, String(value));
      }
    });

    const url = `/api/purchase/invoices${query.toString() ? `?${query.toString()}` : ''}`;

    try {
      const response = await apiClient.get(url);

      if (!response.success) {
        throw new Error(response.message || 'Failed to fetch purchase invoices');
      }

      const data = response.data || {};

      return {
        success: response.success,
        data: data.data || [],
        stats: data.stats || {
          todayCount: 0,
          todayAmount: 0,
          monthCount: 0,
          monthAmount: 0,
          draft: 0,
          posted: 0,
          partiallyPaid: 0,
          paid: 0,
          cancelled: 0,
          totalOutstanding: 0
        },
        pagination: data.pagination || {
          page: params.page || 1,
          limit: params.limit || 20,
          total: 0,
          pages: 0,
          hasNext: false,
          hasPrev: false
        }
      };
    } catch (error: any) {
      console.error('Get invoices error:', error);
      throw new Error(error.message || 'Failed to fetch purchase invoices');
    }
  },

  /** Paginated GRN / PO lookup used by the source picker modal. */
  searchAvailableSourcePage: async (
    sourceType: 'grn' | 'po',
    params: { search?: string; page?: number; limit?: number }
  ): Promise<{
    data: (GRNSource | POSource)[];
    pagination: { page: number; limit: number; total: number; pages: number };
  }> => {
    const page = params.page || 1;
    const limit = params.limit || 8;
    const base = sourceType === 'grn' ? 'available-grns' : 'available-pos';
    const query = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (params.search?.trim()) query.set('search', params.search.trim());
    try {
      const response = await apiClient.get(`/api/purchase/invoices/${base}?${query.toString()}`);
      if (!response.success) {
        throw new Error(response.message || 'Failed to load documents');
      }
      const body = response.data || {};
      return {
        data: body.data || [],
        pagination: body.pagination || { page, limit, total: (body.data || []).length, pages: 1 },
      };
    } catch (error: any) {
      console.error('Search source page error:', error);
      return { data: [], pagination: { page, limit, total: 0, pages: 1 } };
    }
  },

  searchAvailableSource: async (sourceType: 'grn' | 'po', query: string, limit: number = 10): Promise<(GRNSource | POSource)[]> => {
    try {
      const endpoint = sourceType === 'grn'
        ? `/api/purchase/invoices/available-grns?search=${encodeURIComponent(query)}&limit=${limit}`
        : `/api/purchase/invoices/available-pos?search=${encodeURIComponent(query)}&limit=${limit}`;

      const response = await apiClient.get(endpoint);
      if (!response.success) {
        throw new Error(response.message || 'Failed to search source');
      }
      return response.data?.data || [];
    } catch (error: any) {
      console.error('Search source error:', error);
      return [];
    }
  },

  createInvoice: async (data: CreateInvoiceRequest): Promise<PurchaseInvoiceModel> => {
    try {
      const multiGrn = (data.goodsReceivingIds || []).length > 1;
      const multiPo = (data.purchaseOrderIds || []).length > 1;
      const mixed =
        (data.goodsReceivingIds || []).length > 0 && (data.purchaseOrderIds || []).length > 0;

      let endpoint = '/api/purchase/invoices/from-po';
      if (multiGrn || multiPo || mixed || ((data.goodsReceivingIds || []).length === 1 && !data.goodsReceivingId)) {
        endpoint = '/api/purchase/invoices/from-sources';
      } else if (data.goodsReceivingId || (data.goodsReceivingIds || []).length === 1) {
        endpoint = '/api/purchase/invoices/from-grn';
        if (!data.goodsReceivingId && data.goodsReceivingIds?.[0]) {
          data = { ...data, goodsReceivingId: data.goodsReceivingIds[0] };
        }
      } else if ((data.purchaseOrderIds || []).length === 1 && !data.purchaseOrderId) {
        data = { ...data, purchaseOrderId: data.purchaseOrderIds![0] };
      }
      if ((data.goodsReceivingIds?.length || 0) + (data.purchaseOrderIds?.length || 0) > 1) {
        endpoint = '/api/purchase/invoices/from-sources';
      }

      const response = await apiClient.post(endpoint, data);
      if (!response.success) {
        throw new Error(response.message || 'Failed to create purchase invoice');
      }
      return response.data?.data;
    } catch (error: any) {
      console.error('Create invoice error:', error);
      throw new Error(error.message || 'Failed to create purchase invoice');
    }
  },

  createManualInvoice: async (data: CreateManualInvoiceRequest): Promise<PurchaseInvoiceModel> => {
    try {
      const response = await apiClient.post('/api/purchase/invoices/manual', data);
      if (!response.success) {
        throw new Error(response.message || 'Failed to create manual purchase invoice');
      }
      return response.data?.data;
    } catch (error: any) {
      console.error('Create manual invoice error:', error);
      throw new Error(error.message || 'Failed to create manual purchase invoice');
    }
  },

  getInvoiceById: async (id: string): Promise<PurchaseInvoiceModel> => {
    try {
      const response = await apiClient.get(`/api/purchase/invoices/${id}`);
      if (!response.success) {
        throw new Error(response.message || 'Failed to fetch purchase invoice');
      }
      return response.data?.data;
    } catch (error: any) {
      console.error('Get invoice error:', error);
      throw new Error(error.message || 'Failed to fetch purchase invoice');
    }
  },

  postInvoice: async (id: string): Promise<PurchaseInvoiceModel> => {
    try {
      const response = await apiClient.post(`/api/purchase/invoices/${id}/post`);
      if (!response.success) {
        throw new Error(response.message || 'Failed to post invoice');
      }
      return response.data?.data;
    } catch (error: any) {
      console.error('Post invoice error:', error);
      throw new Error(error.message || 'Failed to post invoice');
    }
  },

  cancelInvoice: async (id: string, reason: string): Promise<PurchaseInvoiceModel> => {
    try {
      const response = await apiClient.post(`/api/purchase/invoices/${id}/cancel`, { reason });
      if (!response.success) {
        throw new Error(response.message || 'Failed to cancel invoice');
      }
      return response.data?.data;
    } catch (error: any) {
      console.error('Cancel invoice error:', error);
      throw new Error(error.message || 'Failed to cancel invoice');
    }
  },

  deleteInvoice: async (id: string): Promise<void> => {
    try {
      const response = await apiClient.delete(`/api/purchase/invoices/${id}`);
      if (!response.success) {
        throw new Error(response.message || 'Failed to delete invoice');
      }
    } catch (error: any) {
      console.error('Delete invoice error:', error);
      throw new Error(error.message || 'Failed to delete invoice');
    }
  },

  updateInvoice: async (id: string, data: Partial<CreateInvoiceRequest>): Promise<PurchaseInvoiceModel> => {
    try {
      const response = await apiClient.put(`/api/purchase/invoices/${id}`, data);
      if (!response.success) {
        throw new Error(response.message || 'Failed to update invoice');
      }
      return response.data?.data;
    } catch (error: any) {
      console.error('Update invoice error:', error);
      throw new Error(error.message || 'Failed to update invoice');
    }
  },

  getInvoiceStats: async (params?: { startDate?: string; endDate?: string }): Promise<PurchaseInvoiceStats> => {
    try {
      const query = new URLSearchParams();
      if (params?.startDate) query.append('startDate', params.startDate);
      if (params?.endDate) query.append('endDate', params.endDate);

      const url = `/api/purchase/invoices/stats${query.toString() ? `?${query.toString()}` : ''}`;
      const response = await apiClient.get(url);

      if (!response.success) {
        throw new Error(response.message || 'Failed to fetch invoice stats');
      }

      return response.data?.data || {
        todayCount: 0,
        todayAmount: 0,
        monthCount: 0,
        monthAmount: 0,
        draft: 0,
        posted: 0,
        partiallyPaid: 0,
        paid: 0,
        cancelled: 0,
        totalOutstanding: 0
      };
    } catch (error: any) {
      console.error('Get invoice stats error:', error);
      throw new Error(error.message || 'Failed to fetch invoice stats');
    }
  },

  getInvoicesBySupplier: async (supplierId: string): Promise<PurchaseInvoiceModel[]> => {
    try {
      const response = await apiClient.get(`/api/purchase/invoices/supplier/${supplierId}`);
      if (!response.success) {
        throw new Error(response.message || 'Failed to fetch invoices');
      }
      return response.data?.data || [];
    } catch (error: any) {
      console.error('Get invoices by supplier error:', error);
      throw new Error(error.message || 'Failed to fetch invoices');
    }
  },

  exportInvoices: async (params?: {
    format?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<string> => {
    try {
      const query = new URLSearchParams();
      if (params?.format) query.append('format', params.format);
      if (params?.startDate) query.append('startDate', params.startDate);
      if (params?.endDate) query.append('endDate', params.endDate);

      const url = `/api/purchase/invoices/export${query.toString() ? `?${query.toString()}` : ''}`;
      const response = await apiClient.get(url);

      if (!response.success) {
        throw new Error(response.message || 'Failed to export invoices');
      }

      return response.data?.data || response.data?.url || '';
    } catch (error: any) {
      console.error('Export invoices error:', error);
      throw new Error(error.message || 'Failed to export invoices');
    }
  }
};