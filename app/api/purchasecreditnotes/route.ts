import { apiClient } from '@/lib/api-client';

export interface PurchaseCreditNoteModel {
  id: string;
  creditNumber: string;
  creditDate: string;
  supplierId: string;
  supplierName: string;
  purchaseInvoiceId?: string | null;
  purchaseInvoiceNumber?: string | null;
  reasonType: string;
  reason?: string;
  amount: number;
  appliedAmount: number;
  remainingAmount: number;
  status: string;
  notes?: string | null;
  applications?: Array<{
    id: string;
    purchaseInvoiceId: string;
    amount: number;
    appliedAt: string;
  }>;
}

export interface OpenPurchaseInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  grandTotal: number;
  paidAmount: number;
  outstanding: number;
  invoiceStatus: string;
  paymentStatus: string;
}

export interface PurchaseCreditNoteStats {
  total: number;
  amount: number;
  applied: number;
  remaining: number;
}

export const purchaseCreditNoteService = {
  getCreditNotes: async (params: Record<string, string | number | undefined> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.append(k, String(v));
    });
    const response = await apiClient.get(
      `/api/purchase/credit-notes${query.toString() ? `?${query}` : ''}`
    );
    if (!response.success) throw new Error(response.message || 'Failed to load credit notes');
    const body = response.data || {};
    const rows = Array.isArray(body)
      ? body
      : Array.isArray(body.data)
        ? body.data
        : [];
    return {
      data: rows as PurchaseCreditNoteModel[],
      stats: (body.stats || { total: 0, amount: 0, applied: 0, remaining: 0 }) as PurchaseCreditNoteStats,
      pagination: body.pagination,
    };
  },

  createCreditNote: async (payload: {
    supplierId: string;
    purchaseInvoiceId?: string;
    amount: number;
    reasonType: string;
    reason?: string;
    notes?: string;
    creditDate?: string;
    applyToInvoice?: boolean;
  }) => {
    const response = await apiClient.post('/api/purchase/credit-notes', payload);
    if (!response.success) throw new Error(response.message || 'Failed to issue credit note');
    return response.data?.data;
  },

  applyCreditNote: async (id: string, invoiceId: string, amount?: number) => {
    const response = await apiClient.post(`/api/purchase/credit-notes/${id}/apply`, {
      invoiceId,
      amount,
    });
    if (!response.success) throw new Error(response.message || 'Failed to apply credit');
    return response.data?.data;
  },

  cancelCreditNote: async (id: string, reason?: string) => {
    const response = await apiClient.post(`/api/purchase/credit-notes/${id}/cancel`, { reason });
    if (!response.success) throw new Error(response.message || 'Failed to cancel credit note');
    return response.data?.data;
  },

  getOpenInvoices: async (supplierId: string): Promise<OpenPurchaseInvoice[]> => {
    const response = await apiClient.get(
      `/api/purchase/credit-notes/supplier/${supplierId}/open-invoices`
    );
    if (!response.success) throw new Error(response.message || 'Failed to load invoices');
    const body = response.data;
    return (body?.data || body || []) as OpenPurchaseInvoice[];
  },
};
