'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, RefreshCw, Plus, Eye, X, Download, Edit3, Save, Loader2, Trash2, FileText, Banknote, Printer, PenLine } from 'lucide-react';
import { SalesInvoice, InvoiceStats } from '@/types/sales-invoice';
import CreateInvoiceWizard from '@/components/sales-invoices/CreateInvoiceWizard';
import CreatePaymentFromInvoiceModal from '@/components/sales/CreatePaymentFromInvoiceModal';
import PDFService from '@/lib/pdf-service';
import { ProductPicker, type PickedProduct } from '@/manufacturing/_components/ProductPicker';
import { productService } from '../../api/product/route';
import { useCurrency } from '@/lib/currency-context';
import InstallmentSchedulePanel from '@/components/installments/InstallmentSchedulePanel';
import {
  PeriodFilter,
  makePeriodValue,
  resolvePeriod,
  type PeriodValue,
} from '@/components/common/PeriodFilter';
import { CustomerFilter, type CustomerFilterValue } from '@/components/common/CustomerFilter';
import { SalesDocumentModal } from '@/components/sales-documents/SalesDocumentModal';
import { mapInvoiceToDocument } from '@/lib/sales-document';
import { useModulePageVisible } from '@/components/ModuleViewHost';

const STATUS_COLORS: Record<string, string> = {
  'Draft': 'bg-orange-100 text-orange-700',
  'Posted': 'bg-blue-100 text-blue-700',
  'Partially Paid': 'bg-purple-100 text-purple-700',
  'Paid': 'bg-green-100 text-green-700',
  'Cancelled': 'bg-red-100 text-red-700',
};

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  'Unpaid': 'bg-red-100 text-red-700',
  'Partial': 'bg-yellow-100 text-yellow-700',
  'Paid': 'bg-green-100 text-green-700',
  'Overdue': 'bg-red-100 text-red-800',
};

const pill = (map: Record<string, string>, val: string) =>
  `text-xs font-semibold px-2.5 py-1 rounded-full ${map[val] ?? 'bg-gray-100 text-gray-700'}`;

const STATUS_OPTIONS = ['all', 'Draft', 'Posted', 'Partially Paid', 'Paid', 'Cancelled'];

function SalesInvoicesPageInner({
  preferWizardCreate = false,
}: {
  /** When true (e.g. Accounting embed), open create wizard in-place instead of leaving the module. */
  preferWizardCreate?: boolean;
} = {}) {
  const router = useRouter();
  const routedSearch = useSearchParams().get('search') || '';
  const isPageVisible = useModulePageVisible();
  const { formatAmount } = useCurrency();
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [stats, setStats] = useState<InvoiceStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [showCreateWizard, setShowCreateWizard] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoice | null>(null);
  const [invoiceStartEditing, setInvoiceStartEditing] = useState(false);
  const [createPaymentInvoice, setCreatePaymentInvoice] = useState<SalesInvoice | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState(routedSearch);
  const [statusFilter, setStatusFilter] = useState('all');
  const [draftPeriod, setDraftPeriod] = useState<PeriodValue>(makePeriodValue);
  const [period, setPeriod] = useState<PeriodValue>(makePeriodValue);
  const [customerFilter, setCustomerFilter] = useState<CustomerFilterValue | null>(null);
  const [reportInvoice, setReportInvoice] = useState<SalesInvoice | null>(null);
  const periodRange = useMemo(() => resolvePeriod(period), [period]);

  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('auth_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const params = new URLSearchParams({
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (searchTerm) params.append('search', searchTerm);
      if (customerFilter?.id) params.append('customerId', customerFilter.id);
      if (periodRange.fromDate) params.append('fromDate', periodRange.fromDate);
      if (periodRange.toDate) params.append('toDate', periodRange.toDate);

      const response = await fetch(`/api/sales-invoices?${params.toString()}`, {
        headers,
        cache: 'no-store',
      });
      const result = await response.json();

      if (result.success && result.data) {
        setInvoices(result.data);
        if (result.kpi) {
          setStats(result.kpi);
        }
      }
    } catch (error) {
      console.error('Failed to fetch invoices:', error);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchTerm, customerFilter?.id, periodRange.fromDate, periodRange.toDate]);

  // Keep-alive keeps this list mounted after Create Invoice — refetch when it is shown again.
  useEffect(() => {
    if (!isPageVisible) return;
    void fetchInvoices();
  }, [fetchInvoices, isPageVisible]);

  const handleCreateSuccess = (created?: SalesInvoice) => {
    setShowCreateWizard(false);
    fetchInvoices();
    if (created?.id) {
      setInvoiceStartEditing(false);
      setSelectedInvoice(created);
    }
  };

  const handleInvoiceClick = async (invoice: SalesInvoice, startEditing = false) => {
    setInvoiceStartEditing(startEditing);
    setSelectedInvoice(invoice);
    try {
      const { apiClient } = await import('@/lib/api-client');
      // Use backend path (/api/sales/invoices/:id) — Next rewrite. The local
      // /api/sales-invoices/[id] BFF was proxied away and returned HTML 404.
      const result = await apiClient.get(`/api/sales/invoices/${invoice.id}`);
      const data = result.data?.data || result.data;
      let detailed = result.success && data?.id ? data : invoice;

      const needsSchedule =
        Boolean(detailed.isInstallmentSale || invoice.isInstallmentSale) &&
        !(detailed.installmentSchedules || []).length;
      if (needsSchedule) {
        try {
          const sched = await apiClient.get(
            `/api/installments/sales-invoices/${invoice.id}/schedule`
          );
          const payload = sched.data?.data || sched.data;
          if (payload?.lines?.length) {
            detailed = { ...detailed, installmentSchedules: payload.lines };
          }
        } catch {
          /* schedule optional */
        }
      }

      setSelectedInvoice(detailed);
    } catch {
      /* keep list row data */
    }
  };

  const handleCancelInvoice = async (id: string) => {
    if (!confirm('Are you sure you want to cancel this invoice?')) return;

    try {
      setActionLoading(`cancel-${id}`);
      const token = localStorage.getItem('auth_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`/api/sales/invoices/${id}/cancel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason: 'Cancelled by user' }),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || `Failed to cancel invoice (${response.status})`);
      }

      alert('Invoice cancelled successfully');
      fetchInvoices();
    } catch (error) {
      console.error('Failed to cancel invoice:', error);
      alert('Failed to cancel invoice');
    } finally {
      setActionLoading(null);
    }
  };

  const authHeaders = (): Record<string, string> => {
    const token = localStorage.getItem('auth_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  const handleSaveInvoiceEdit = async (id: string, data: Record<string, unknown>) => {
    try {
      setActionLoading(`save-${id}`);
      const response = await fetch(`/api/sales-invoices/${id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Failed to update invoice');
      }
      setSelectedInvoice(result.data || null);
      fetchInvoices();
      alert('Invoice updated successfully');
    } catch (error: any) {
      console.error('Failed to update invoice:', error);
      alert(error.message || 'Failed to update invoice');
    } finally {
      setActionLoading(null);
    }
  };

  const loadInvoiceForPdf = async (invoice: SalesInvoice): Promise<SalesInvoice> => {
    // Always reload detail so nested customer.address is available for Bill To
    const response = await fetch(`/api/sales-invoices/${invoice.id}`, { headers: authHeaders() });
    const result = await response.json();
    if (result?.success && result.data) return result.data;
    return invoice;
  };

  const handleDownloadInvoicePDF = async (invoice: SalesInvoice) => {
    try {
      setActionLoading(`pdf-${invoice.id}`);
      const data = await loadInvoiceForPdf(invoice);
      await PDFService.downloadInvoicePDF(data, undefined, `Sales_Invoice_${data.invoiceNumber}.pdf`);
    } catch (error: any) {
      console.error('Failed to download invoice:', error);
      alert(error.message || 'Failed to download invoice PDF');
    } finally {
      setActionLoading(null);
    }
  };

  const handlePrintInvoice = async (invoice: SalesInvoice) => {
    try {
      setActionLoading(`print-${invoice.id}`);
      const data = await loadInvoiceForPdf(invoice);
      await PDFService.printInvoicePDF(data);
    } catch (error: any) {
      console.error('Failed to print invoice:', error);
      alert(error.message || 'Failed to print invoice');
    } finally {
      setActionLoading(null);
    }
  };

  const formatCurrency = (value: number) => formatAmount(Number(value) || 0);

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Sales Invoices</h1>
        <p className="text-gray-600">Manage your sales invoices and track payments</p>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <p className="text-sm text-gray-600">Total Invoices</p>
            <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
          </div>
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <p className="text-sm text-gray-600">Draft</p>
            <p className="text-2xl font-bold text-orange-600">{stats.draft}</p>
          </div>
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <p className="text-sm text-gray-600">Posted</p>
            <p className="text-2xl font-bold text-blue-600">{stats.posted}</p>
          </div>
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <p className="text-sm text-gray-600">Outstanding</p>
            <p className="text-2xl font-bold text-purple-600">{formatCurrency(stats.outstanding)}</p>
          </div>
        </div>
      )}

      <div className="mb-6">
        <PeriodFilter
          value={draftPeriod}
          onChange={setDraftPeriod}
          onApply={() => setPeriod({ ...draftPeriod })}
          onReset={() => {
            const empty = makePeriodValue();
            setDraftPeriod(empty);
            setPeriod(empty);
            setCustomerFilter(null);
          }}
          appliedLabel={periodRange.label}
        />
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Search invoices..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#014582] focus:border-transparent"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#014582] focus:border-transparent"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option === 'all' ? 'All Status' : option}
              </option>
            ))}
          </select>
          <CustomerFilter
            value={customerFilter}
            onChange={(next) => setCustomerFilter(next)}
          />
          <button
            onClick={fetchInvoices}
            className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <RefreshCw size={18} className="text-gray-600" />
          </button>
          <button
            onClick={() => router.push('/sales/invoices/create?source=manual')}
            className="flex items-center gap-2 px-4 py-2 border border-[#014582] text-[#014582] rounded-lg hover:bg-[#014582]/5 transition-colors font-medium text-sm"
          >
            <PenLine size={18} />
            Manual
          </button>
          <button
            onClick={() =>
              preferWizardCreate
                ? setShowCreateWizard(true)
                : router.push('/sales/invoices/create')
            }
            className="flex items-center gap-2 px-4 py-2 bg-[#014582] text-white rounded-lg hover:bg-[#01366a] transition-colors font-medium text-sm shadow-sm"
          >
            <Plus size={18} />
            Create Invoice
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Invoice #
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Order #
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Customer
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Date
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Status
              </th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Payment Status
              </th>
              <th className="text-right px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Total
              </th>
              <th className="text-right px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                  Loading invoices...
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                  No invoices found
                </td>
              </tr>
            ) : (
              invoices.map((invoice) => (
                <tr key={invoice.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="font-semibold text-[#014582]">{invoice.invoiceNumber}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    <p>{invoice.orderNumber || '-'}</p>
                    {invoice.jobCardNumber ? (
                      <p className="text-xs text-gray-500 mt-0.5">Job Card {invoice.jobCardNumber}</p>
                    ) : null}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    {invoice.customerName}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    {new Date(invoice.invoiceDate).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={pill(STATUS_COLORS, invoice.invoiceStatus)}>
                      {invoice.invoiceStatus}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={pill(PAYMENT_STATUS_COLORS, invoice.paymentStatus)}>
                      {invoice.paymentStatus}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 text-right font-semibold">
                    {formatCurrency(invoice.grandTotal)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => setReportInvoice(invoice)}
                        className="p-1.5 text-gray-600 hover:text-[#014582] hover:bg-blue-50 rounded transition-colors"
                        title="Invoice Report"
                      >
                        <FileText size={16} />
                      </button>
                      <button
                        onClick={() => handlePrintInvoice(invoice)}
                        disabled={actionLoading === `print-${invoice.id}`}
                        className="p-1.5 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors disabled:opacity-50"
                        title="Print"
                      >
                        <Printer size={16} />
                      </button>
                      <button
                        onClick={() => handleDownloadInvoicePDF(invoice)}
                        disabled={actionLoading === `pdf-${invoice.id}`}
                        className="p-1.5 text-gray-600 hover:text-purple-600 hover:bg-purple-50 rounded transition-colors disabled:opacity-50"
                        title="Download PDF"
                      >
                        <Download size={16} />
                      </button>
                      <button
                        onClick={() => handleInvoiceClick(invoice)}
                        className="p-1.5 text-gray-600 hover:text-[#014582] hover:bg-gray-100 rounded transition-colors"
                        title="View Details"
                      >
                        <Eye size={16} />
                      </button>
                      {(invoice.invoiceStatus === 'Draft' || invoice.invoiceStatus === 'Posted') && invoice.paidAmount === 0 && (
                        <button
                          onClick={() => handleCancelInvoice(invoice.id)}
                          disabled={actionLoading === `cancel-${invoice.id}`}
                          className="p-1.5 text-gray-600 hover:text-red-600 hover:bg-gray-100 rounded transition-colors disabled:opacity-50"
                          title="Cancel Invoice"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Invoice Wizard */}
      {showCreateWizard && (
        <CreateInvoiceWizard onClose={() => setShowCreateWizard(false)} onSuccess={handleCreateSuccess} />
      )}

      {selectedInvoice && (
        <SalesInvoiceDetailModal
          invoice={selectedInvoice}
          initialEditing={invoiceStartEditing}
          onClose={() => {
            setSelectedInvoice(null);
            setInvoiceStartEditing(false);
          }}
          onSaveEdit={handleSaveInvoiceEdit}
          onDownloadPDF={handleDownloadInvoicePDF}
          onPrint={handlePrintInvoice}
          onReport={() => {
            setSelectedInvoice(null);
            setInvoiceStartEditing(false);
            setReportInvoice(selectedInvoice);
          }}
          onCreatePayment={(inv) => {
            setSelectedInvoice(null);
            setInvoiceStartEditing(false);
            setCreatePaymentInvoice(inv);
          }}
          actionLoading={actionLoading}
          formatCurrency={formatCurrency}
          pill={pill}
        />
      )}

      {createPaymentInvoice && (
        <CreatePaymentFromInvoiceModal
          invoice={createPaymentInvoice}
          onClose={() => setCreatePaymentInvoice(null)}
          onCreated={() => {
            void fetchInvoices();
          }}
          formatCurrency={formatCurrency}
        />
      )}

      {reportInvoice && (
        <SalesDocumentModal
          document={mapInvoiceToDocument(reportInvoice)}
          onClose={() => setReportInvoice(null)}
        />
      )}
    </div>
  );
}

function SalesInvoiceDetailModal({
  invoice,
  initialEditing = false,
  onClose,
  onSaveEdit,
  onDownloadPDF,
  onPrint,
  onReport,
  onCreatePayment,
  actionLoading,
  formatCurrency,
  pill,
}: {
  invoice: SalesInvoice;
  initialEditing?: boolean;
  onClose: () => void;
  onSaveEdit: (id: string, data: Record<string, unknown>) => Promise<void>;
  onDownloadPDF: (invoice: SalesInvoice) => Promise<void>;
  onPrint?: (invoice: SalesInvoice) => Promise<void>;
  onReport?: () => void;
  onCreatePayment?: (invoice: SalesInvoice) => void;
  actionLoading: string | null;
  formatCurrency: (value: number) => string;
  pill: (map: Record<string, string>, val: string) => string;
}) {
  const canEdit = invoice.invoiceStatus === 'Draft';
  const canCreatePayment =
    Number(invoice.outstanding) > 0 &&
    !['Draft', 'Cancelled', 'Paid'].includes(invoice.invoiceStatus);
  const [editing, setEditing] = useState(Boolean(initialEditing) && canEdit);
  const [form, setForm] = useState({
    invoiceDate: invoice.invoiceDate?.slice?.(0, 10) || invoice.invoiceDate,
    dueDate: invoice.dueDate?.slice?.(0, 10) || invoice.dueDate,
    paymentTerms: invoice.paymentTerms || 'Net 30',
    notes: invoice.notes || '',
    items: (invoice.items || []).map((item) => ({
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount || 0,
      taxRate: item.taxRate || 0,
      notes: item.notes || '',
    })),
  });

  const addProductsToInvoice = async (picked: PickedProduct[]) => {
    if (!picked.length) return;
    const additions: typeof form.items = [];
    for (const p of picked) {
      if (form.items.some((row) => row.productId === p.id)) continue;
      try {
        const full = await productService.getProductById(p.id);
        additions.push({
          productId: p.id,
          productName: full.name || p.name,
          sku: full.sku || p.sku || '',
          quantity: 1,
          unitPrice: Number(full.sellingPrice) || 0,
          discount: 0,
          taxRate: Number(full.taxRate) || 0,
          notes: '',
        });
      } catch {
        additions.push({
          productId: p.id,
          productName: p.name,
          sku: p.sku || '',
          quantity: 1,
          unitPrice: 0,
          discount: 0,
          taxRate: 0,
          notes: '',
        });
      }
    }
    if (additions.length) {
      setForm((prev) => ({ ...prev, items: [...prev.items, ...additions] }));
    }
  };

  useEffect(() => {
    setEditing(Boolean(initialEditing) && invoice.invoiceStatus === 'Draft');
    setForm({
      invoiceDate: invoice.invoiceDate?.slice?.(0, 10) || invoice.invoiceDate,
      dueDate: invoice.dueDate?.slice?.(0, 10) || invoice.dueDate,
      paymentTerms: invoice.paymentTerms || 'Net 30',
      notes: invoice.notes || '',
      items: (invoice.items || []).map((item) => ({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount || 0,
        taxRate: item.taxRate || 0,
        notes: item.notes || '',
      })),
    });
  }, [invoice.id, invoice.invoiceStatus, invoice.invoiceDate, invoice.dueDate, invoice.paymentTerms, invoice.notes, invoice.items, initialEditing]);

  const previewTotals = form.items.reduce(
    (acc, item) => {
      const lineTotal = item.quantity * item.unitPrice;
      const discountAmount = (lineTotal * item.discount) / 100;
      const taxable = lineTotal - discountAmount;
      const taxAmount = (taxable * item.taxRate) / 100;
      acc.subtotal += lineTotal;
      acc.discount += discountAmount;
      acc.tax += taxAmount;
      return acc;
    },
    { subtotal: 0, discount: 0, tax: 0 }
  );
  const previewGrand = previewTotals.subtotal - previewTotals.discount + previewTotals.tax;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">{invoice.invoiceNumber}</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <X size={20} className="text-gray-500" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-sm text-gray-500">Customer</p>
              <p className="font-semibold text-gray-900">{invoice.customerName}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Order #</p>
              <p className="font-semibold text-gray-900">{invoice.orderNumber || '-'}</p>
            </div>
            {invoice.jobCardNumber ? (
              <div>
                <p className="text-sm text-gray-500">Job Card #</p>
                <p className="font-semibold text-gray-900">{invoice.jobCardNumber}</p>
              </div>
            ) : null}
            <div>
              <p className="text-sm text-gray-500">Invoice Date</p>
              {editing ? (
                <input type="date" className="mt-1 w-full rounded-lg border px-3 py-1.5 text-sm" value={form.invoiceDate} onChange={(e) => setForm((p) => ({ ...p, invoiceDate: e.target.value }))} />
              ) : (
                <p className="font-semibold text-gray-900">{new Date(invoice.invoiceDate).toLocaleDateString()}</p>
              )}
            </div>
            <div>
              <p className="text-sm text-gray-500">Due Date</p>
              {editing ? (
                <input type="date" className="mt-1 w-full rounded-lg border px-3 py-1.5 text-sm" value={form.dueDate} onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))} />
              ) : (
                <p className="font-semibold text-gray-900">{new Date(invoice.dueDate).toLocaleDateString()}</p>
              )}
            </div>
            <div>
              <p className="text-sm text-gray-500">Invoice Status</p>
              <span className={pill(STATUS_COLORS, invoice.invoiceStatus)}>{invoice.invoiceStatus}</span>
            </div>
            <div>
              <p className="text-sm text-gray-500">Payment Status</p>
              <span className={pill(PAYMENT_STATUS_COLORS, invoice.paymentStatus)}>{invoice.paymentStatus}</span>
            </div>
          </div>

          <div className="mb-6">
            <p className="text-sm text-gray-500 mb-1">Notes</p>
            {editing ? (
              <textarea className="w-full rounded-lg border px-3 py-2 text-sm" rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
            ) : (
              <p className="text-sm text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">{invoice.notes || '—'}</p>
            )}
          </div>

          <div className="mb-6">
            <div className="flex items-center justify-between mb-3 gap-3">
              <h3 className="font-semibold text-gray-900">Invoice Items</h3>
              {editing && (
                <div className="min-w-[220px] flex-1 max-w-sm">
                  <ProductPicker
                    selected={[]}
                    onChange={addProductsToInvoice}
                    multiple
                    placeholder="Add products…"
                  />
                </div>
              )}
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600">Product</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600">Qty</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600">Price</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600">Disc%</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-gray-600">Tax%</th>
                    {editing && <th className="px-4 py-2 w-10" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {form.items.map((item, index) => (
                    <tr key={`${item.productId}-${index}`}>
                      <td className="px-4 py-3 text-sm">
                        <p className="font-medium text-gray-900">{item.productName}</p>
                        <p className="text-xs text-gray-500">{item.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-sm text-right">
                        {editing ? (
                          <input type="number" min="1" className="w-16 rounded border px-2 py-1 text-right" value={item.quantity} onChange={(e) => setForm((p) => ({ ...p, items: p.items.map((row, i) => i === index ? { ...row, quantity: parseFloat(e.target.value) || 0 } : row) }))} />
                        ) : item.quantity}
                      </td>
                      <td className="px-4 py-3 text-sm text-right">
                        {editing ? (
                          <input type="number" min="0" step="0.01" className="w-20 rounded border px-2 py-1 text-right" value={item.unitPrice} onChange={(e) => setForm((p) => ({ ...p, items: p.items.map((row, i) => i === index ? { ...row, unitPrice: parseFloat(e.target.value) || 0 } : row) }))} />
                        ) : formatCurrency(item.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-sm text-right">
                        {editing ? (
                          <input type="number" min="0" className="w-16 rounded border px-2 py-1 text-right" value={item.discount} onChange={(e) => setForm((p) => ({ ...p, items: p.items.map((row, i) => i === index ? { ...row, discount: parseFloat(e.target.value) || 0 } : row) }))} />
                        ) : `${item.discount}%`}
                      </td>
                      <td className="px-4 py-3 text-sm text-right">
                        {editing ? (
                          <input type="number" min="0" className="w-16 rounded border px-2 py-1 text-right" value={item.taxRate} onChange={(e) => setForm((p) => ({ ...p, items: p.items.map((row, i) => i === index ? { ...row, taxRate: parseFloat(e.target.value) || 0 } : row) }))} />
                        ) : `${item.taxRate}%`}
                      </td>
                      {editing && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== index) }))}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                            title="Remove line"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-4 bg-gray-50 border border-gray-100 rounded-lg space-y-2">
            <div className="flex justify-between text-gray-700"><span>Subtotal</span><span>{formatCurrency(editing ? previewTotals.subtotal : invoice.subtotal)}</span></div>
            <div className="flex justify-between text-red-600"><span>Discount</span><span>-{formatCurrency(editing ? previewTotals.discount : invoice.discountTotal)}</span></div>
            <div className="flex justify-between text-blue-600"><span>Tax</span><span>{formatCurrency(editing ? previewTotals.tax : invoice.taxTotal)}</span></div>
            <div className="flex justify-between text-gray-700"><span>Paid</span><span>{formatCurrency(invoice.paidAmount || 0)}</span></div>
            <div className="flex justify-between text-gray-700"><span>Outstanding</span><span>{formatCurrency(invoice.outstanding || 0)}</span></div>
            <div className="border-t border-gray-200 pt-2 flex justify-between font-bold text-gray-900">
              <span>Grand Total</span>
              <span className="text-[#014582]">{formatCurrency(editing ? previewGrand : invoice.grandTotal)}</span>
            </div>
          </div>

          <InstallmentSchedulePanel
            isInstallment={Boolean(invoice.isInstallmentSale)}
            downPaymentAmount={invoice.downPaymentAmount}
            installmentCount={invoice.installmentCount}
            installmentFrequency={invoice.installmentFrequency}
            installmentAmount={invoice.installmentAmount}
            lines={invoice.installmentSchedules || []}
            invoiceOutstanding={invoice.outstanding}
            formatCurrency={formatCurrency}
            scheduleHref={`/sales/installments/${encodeURIComponent(invoice.id)}`}
            collectHref={
              invoice.outstanding > 0 && invoice.invoiceStatus !== 'Cancelled'
                ? `/sales/installments/${encodeURIComponent(invoice.id)}/collect`
                : undefined
            }
            collectLabel="Collect installment"
            side="sales"
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 px-6 py-4 border-t border-gray-100 bg-gray-50">
          {canEdit && !editing && (
            <button onClick={() => setEditing(true)} className="px-4 py-2 bg-slate-700 text-white rounded-lg text-sm font-semibold hover:bg-slate-800 flex items-center gap-2">
              <Edit3 className="w-4 h-4" /> Edit
            </button>
          )}
          {canEdit && editing && (
            <button
              onClick={async () => {
                await onSaveEdit(invoice.id, form);
                setEditing(false);
              }}
              disabled={actionLoading === `save-${invoice.id}`}
              className="px-4 py-2 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a] disabled:opacity-50 flex items-center gap-2"
            >
              {actionLoading === `save-${invoice.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save
            </button>
          )}
          {canCreatePayment && !editing && onCreatePayment && (
            <button
              type="button"
              onClick={() => onCreatePayment(invoice)}
              className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold hover:bg-teal-700 flex items-center gap-2"
            >
              <Banknote className="w-4 h-4" /> Record Payment
            </button>
          )}
          <button onClick={onClose} className="px-5 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200 rounded-lg transition-all">Close</button>
          {onReport && (
            <button
              type="button"
              onClick={onReport}
              className="px-5 py-2 text-sm font-semibold border border-[#014582] text-[#014582] hover:bg-[#014582]/5 rounded-lg transition-all flex items-center justify-center gap-2"
            >
              <FileText className="w-3.5 h-3.5" /> Report
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              onClick={() => onPrint(invoice)}
              disabled={actionLoading === `print-${invoice.id}`}
              className="px-5 py-2 text-sm font-semibold border border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {actionLoading === `print-${invoice.id}` ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              Print
            </button>
          )}
          <button
            onClick={() => onDownloadPDF(invoice)}
            disabled={actionLoading === `pdf-${invoice.id}`}
            className="px-5 py-2 text-sm font-semibold border border-purple-500 text-purple-600 hover:bg-purple-50 rounded-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF
          </button>
        </div>
      </div>
    </div>
  );
}
export function SalesInvoicesPage(props: { preferWizardCreate?: boolean } = {}) {
  return (
    <Suspense fallback={null}>
      <SalesInvoicesPageInner {...props} />
    </Suspense>
  );
}

export default function SalesRoutePlaceholder() {
  return null;
}
