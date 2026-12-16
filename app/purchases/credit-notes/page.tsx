'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft, Search, Plus, Eye, Loader2, X, Check, RefreshCw,
  FileText, Building2, Calendar, DollarSign,
} from 'lucide-react';
import {
  purchaseCreditNoteService,
  type PurchaseCreditNoteModel,
  type PurchaseCreditNoteStats,
  type OpenPurchaseInvoice,
} from '../../api/purchasecreditnotes/route';
import { purchaseOrderService, type Supplier } from '../../api/purchaseorder/route';

const REASONS = ['Price Adjustment', 'Discount', 'Return Credit', 'Damaged', 'Overcharge', 'Other'];

interface CreateFormState {
  selectedSupplier: Supplier | null;
  supplierSearchResults: Supplier[];
  isSearchingSuppliers: boolean;
  openInvoices: OpenPurchaseInvoice[];
  isLoadingInvoices: boolean;
  invoiceId: string;
  amount: string;
  creditDate: string;
  reasonType: string;
  reason: string;
  notes: string;
  applyNow: boolean;
}

const emptyForm = (): CreateFormState => ({
  selectedSupplier: null,
  supplierSearchResults: [],
  isSearchingSuppliers: false,
  openInvoices: [],
  isLoadingInvoices: false,
  invoiceId: '',
  amount: '',
  creditDate: new Date().toISOString().split('T')[0],
  reasonType: 'Price Adjustment',
  reason: '',
  notes: '',
  applyNow: true,
});

function formatCurrency(amount: number) {
  return `Rs. ${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(date: string) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getStatusColor(status: string) {
  switch (status) {
    case 'Applied':
      return 'bg-green-100 text-green-700';
    case 'Partially Applied':
      return 'bg-blue-100 text-blue-700';
    case 'Cancelled':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-amber-100 text-amber-700';
  }
}

function PurchaseCreditNotesPage() {
  const searchParams = useSearchParams();
  const routedSearch = searchParams.get('search') || '';
  const [notes, setNotes] = useState<PurchaseCreditNoteModel[]>([]);
  const [stats, setStats] = useState<PurchaseCreditNoteStats>({ total: 0, amount: 0, applied: 0, remaining: 0 });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState(routedSearch);
  const [status, setStatus] = useState('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formState, setFormState] = useState<CreateFormState>(emptyForm);
  const [viewingNote, setViewingNote] = useState<PurchaseCreditNoteModel | null>(null);
  const [applyNote, setApplyNote] = useState<PurchaseCreditNoteModel | null>(null);
  const [applyInvoices, setApplyInvoices] = useState<OpenPurchaseInvoice[]>([]);
  const [applyInvoiceId, setApplyInvoiceId] = useState('');
  const [applyAmount, setApplyAmount] = useState('');

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await purchaseCreditNoteService.getCreditNotes({
        search: searchTerm || undefined,
        status: status === 'all' ? undefined : status,
        limit: 50,
      });
      setNotes(Array.isArray(res.data) ? res.data : []);
      setStats(res.stats);
    } catch (err: any) {
      alert(err.message || 'Failed to load credit notes');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, status]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  const searchSuppliers = async (query: string) => {
    if (query.trim().length < 2) {
      setFormState((prev) => ({ ...prev, supplierSearchResults: [], isSearchingSuppliers: false }));
      return;
    }
    setFormState((prev) => ({ ...prev, isSearchingSuppliers: true }));
    try {
      const res = await purchaseOrderService.getSuppliersPaginated({ search: query, limit: 8 });
      setFormState((prev) => ({ ...prev, supplierSearchResults: res.data || [], isSearchingSuppliers: false }));
    } catch {
      setFormState((prev) => ({ ...prev, supplierSearchResults: [], isSearchingSuppliers: false }));
    }
  };

  const selectSupplier = async (supplier: Supplier, presetInvoiceId?: string) => {
    setFormState((prev) => ({
      ...prev,
      selectedSupplier: supplier,
      supplierSearchResults: [],
      isLoadingInvoices: true,
      invoiceId: presetInvoiceId || '',
    }));
    try {
      const rows = await purchaseCreditNoteService.getOpenInvoices(supplier.id);
      setFormState((prev) => {
        const match = presetInvoiceId && rows.some((r) => r.id === presetInvoiceId)
          ? rows.find((r) => r.id === presetInvoiceId)
          : null;
        return {
          ...prev,
          openInvoices: rows,
          isLoadingInvoices: false,
          invoiceId: match?.id || prev.invoiceId,
          amount: match && !prev.amount ? String(match.outstanding) : prev.amount,
        };
      });
    } catch {
      setFormState((prev) => ({ ...prev, openInvoices: [], isLoadingInvoices: false }));
    }
  };

  useEffect(() => {
    const sid = searchParams.get('supplierId');
    const iid = searchParams.get('invoiceId');
    if (!sid && !iid) return;
    setShowCreateForm(true);
    if (!sid) return;
    purchaseOrderService.getSuppliersPaginated({ search: '', limit: 50 }).then((res) => {
      const match = (res.data || []).find((s) => s.id === sid);
      if (match) void selectSupplier(match, iid || undefined);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const closeCreateForm = () => {
    setShowCreateForm(false);
    setFormState(emptyForm());
  };

  const handleCreate = async () => {
    if (!formState.selectedSupplier?.id) {
      alert('Please select a supplier');
      return;
    }
    const amt = parseFloat(formState.amount);
    if (isNaN(amt) || amt <= 0) {
      alert('Enter a valid credit amount');
      return;
    }
    if (!formState.reasonType) {
      alert('Select a reason type');
      return;
    }
    setSubmitting(true);
    try {
      await purchaseCreditNoteService.createCreditNote({
        supplierId: formState.selectedSupplier.id,
        purchaseInvoiceId: formState.invoiceId || undefined,
        amount: amt,
        reasonType: formState.reasonType,
        reason: formState.reason,
        notes: formState.notes || undefined,
        creditDate: formState.creditDate,
        applyToInvoice: formState.applyNow && Boolean(formState.invoiceId),
      });
      closeCreateForm();
      fetchNotes();
    } catch (err: any) {
      alert(err.message || 'Failed to issue credit note');
    } finally {
      setSubmitting(false);
    }
  };

  const openApply = async (note: PurchaseCreditNoteModel) => {
    setApplyNote(note);
    const rows = await purchaseCreditNoteService.getOpenInvoices(note.supplierId);
    setApplyInvoices(rows);
    setApplyInvoiceId(rows[0]?.id || '');
    setApplyAmount(String(note.remainingAmount));
  };

  const handleApply = async () => {
    if (!applyNote || !applyInvoiceId) {
      alert('Select an invoice to apply this credit');
      return;
    }
    setSubmitting(true);
    try {
      await purchaseCreditNoteService.applyCreditNote(
        applyNote.id,
        applyInvoiceId,
        applyAmount ? Number(applyAmount) : undefined
      );
      setApplyNote(null);
      setViewingNote(null);
      fetchNotes();
    } catch (err: any) {
      alert(err.message || 'Failed to apply credit');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedInvoice = formState.openInvoices.find((i) => i.id === formState.invoiceId);

  if (showCreateForm) {
    return (
      <CreateCreditNoteForm
        formState={formState}
        setFormState={setFormState}
        searchSuppliers={searchSuppliers}
        selectSupplier={selectSupplier}
        selectedInvoice={selectedInvoice}
        handleCreate={handleCreate}
        closeCreateForm={closeCreateForm}
        submitting={submitting}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/purchases/dashboard" className="p-2 hover:bg-gray-100 rounded-lg transition-all">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </Link>
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileText className="w-6 h-6 text-[#014582]" />
            Purchase Credit Notes
            <span className="text-sm font-normal text-gray-400 ml-2">({stats.total} notes)</span>
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchNotes}
            className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-[#014582] transition-all"
            title="Refresh"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a] transition-all shadow-lg shadow-[#014582]/25"
          >
            <Plus className="w-4 h-4" />
            Issue Credit Note
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <strong>Flow:</strong> Issue a supplier credit note against a posted bill (Dr AP / Cr Purchase Returns).
        Apply it now to reduce remaining payable, or keep unapplied credit for a later invoice.
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs text-gray-400 font-medium">Credit Notes</p>
          <p className="text-xl font-bold text-gray-800 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs text-gray-400 font-medium">Credits Issued</p>
          <p className="text-xl font-bold text-[#014582] mt-1">{formatCurrency(stats.amount)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs text-gray-400 font-medium">Applied to Bills</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">{formatCurrency(stats.applied)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <p className="text-xs text-gray-400 font-medium">Unapplied Credit</p>
          <p className="text-xl font-bold text-amber-600 mt-1">{formatCurrency(stats.remaining)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search credit number, supplier, invoice..."
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
          >
            <option value="all">All statuses</option>
            <option value="Issued">Issued</option>
            <option value="Partially Applied">Partially Applied</option>
            <option value="Applied">Applied</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#014582]" />
            <p className="text-sm text-gray-500 mt-2">Loading credit notes...</p>
          </div>
        ) : notes.length === 0 ? (
          <div className="py-16 text-center text-gray-400">
            <FileText className="w-10 h-10 mx-auto mb-2 text-gray-300" />
            <p className="text-sm font-medium text-gray-500">No purchase credit notes yet</p>
            <p className="text-xs mt-1">Issue a credit note against a supplier bill to reduce remaining AP.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#014582]/5 to-gray-50 border-b-2 border-[#014582]/10">
                  <th className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Credit #</th>
                  <th className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Date</th>
                  <th className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Supplier</th>
                  <th className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Invoice</th>
                  <th className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Reason</th>
                  <th className="text-right px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Amount</th>
                  <th className="text-right px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Applied</th>
                  <th className="text-right px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Remaining</th>
                  <th className="text-left px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Status</th>
                  <th className="text-center px-4 py-3 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Actions</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n) => (
                  <tr key={n.id} className="border-b border-gray-100 hover:bg-[#014582]/[0.025]">
                    <td className="px-4 py-3 font-mono font-bold text-[#014582]">{n.creditNumber}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(n.creditDate)}</td>
                    <td className="px-4 py-3 font-medium text-gray-800">{n.supplierName}</td>
                    <td className="px-4 py-3 text-gray-500">{n.purchaseInvoiceNumber || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{n.reasonType}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatCurrency(n.amount)}</td>
                    <td className="px-4 py-3 text-right text-emerald-600">{formatCurrency(n.appliedAmount)}</td>
                    <td className="px-4 py-3 text-right text-amber-600">{formatCurrency(n.remainingAmount)}</td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${getStatusColor(n.status)}`}>
                        {n.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingNote(n)}
                          className="p-1.5 text-gray-400 hover:text-[#014582] hover:bg-[#014582]/10 rounded-lg"
                          title="View"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {n.status !== 'Cancelled' && n.remainingAmount > 0.01 && (
                          <button
                            type="button"
                            onClick={() => void openApply(n)}
                            className="px-2 py-1 text-[10px] font-bold text-[#014582] hover:bg-[#014582]/10 rounded-lg"
                          >
                            Apply
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {viewingNote && (
        <CreditNoteDetailModal
          note={viewingNote}
          onClose={() => setViewingNote(null)}
          onApply={() => {
            void openApply(viewingNote);
          }}
        />
      )}

      {applyNote && (
        <ApplyCreditModal
          note={applyNote}
          invoices={applyInvoices}
          invoiceId={applyInvoiceId}
          amount={applyAmount}
          submitting={submitting}
          onInvoiceChange={setApplyInvoiceId}
          onAmountChange={setApplyAmount}
          onClose={() => setApplyNote(null)}
          onApply={handleApply}
        />
      )}
    </div>
  );
}

function CreateCreditNoteForm({
  formState,
  setFormState,
  searchSuppliers,
  selectSupplier,
  selectedInvoice,
  handleCreate,
  closeCreateForm,
  submitting,
}: {
  formState: CreateFormState;
  setFormState: React.Dispatch<React.SetStateAction<CreateFormState>>;
  searchSuppliers: (q: string) => void;
  selectSupplier: (s: Supplier) => void;
  selectedInvoice?: OpenPurchaseInvoice;
  handleCreate: () => void;
  closeCreateForm: () => void;
  submitting: boolean;
}) {
  const [supplierSearchQuery, setSupplierSearchQuery] = useState('');

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={closeCreateForm} className="p-2 hover:bg-gray-100 rounded-lg transition-all">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </button>
          <h2 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileText className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
            Issue Credit Note
          </h2>
        </div>
        <button type="button" onClick={closeCreateForm} className="p-2 hover:bg-gray-100 rounded-lg transition-all">
          <X className="w-5 h-5 text-gray-500" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-5">
            <h3 className="text-sm md:text-base font-bold text-gray-700 mb-3">Select Supplier</h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search supplier by name, email, phone..."
                value={formState.selectedSupplier ? formState.selectedSupplier.name : supplierSearchQuery}
                onChange={(e) => {
                  setSupplierSearchQuery(e.target.value);
                  if (formState.selectedSupplier) {
                    setFormState((prev) => ({
                      ...prev,
                      selectedSupplier: null,
                      openInvoices: [],
                      invoiceId: '',
                    }));
                  }
                  searchSuppliers(e.target.value);
                }}
                className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
              />
              {formState.isSearchingSuppliers && (
                <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 p-4">
                  <Loader2 className="w-6 h-6 mx-auto text-[#014582] animate-spin" />
                </div>
              )}
              {formState.supplierSearchResults.length > 0 && !formState.selectedSupplier && (
                <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-60 overflow-y-auto">
                  {formState.supplierSearchResults.map((supplier) => (
                    <button
                      key={supplier.id}
                      type="button"
                      onClick={() => {
                        setSupplierSearchQuery(supplier.name);
                        void selectSupplier(supplier);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-none"
                    >
                      <p className="font-medium text-gray-800 text-sm">{supplier.name}</p>
                      <p className="text-xs text-gray-400">
                        {supplier.email} {supplier.phone ? `• ${supplier.phone}` : ''}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {formState.selectedSupplier && (
              <div className="mt-3 p-3 bg-[#014582]/5 border border-[#014582]/20 rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#014582]/10 flex items-center justify-center">
                      <Building2 className="w-4 h-4 text-[#014582]" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-800 text-sm">{formState.selectedSupplier.name}</p>
                      <p className="text-xs text-gray-500">
                        {formState.selectedSupplier.email || 'No email'}
                        {formState.selectedSupplier.phone ? ` • ${formState.selectedSupplier.phone}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSupplierSearchQuery('');
                      setFormState((prev) => ({
                        ...prev,
                        selectedSupplier: null,
                        openInvoices: [],
                        invoiceId: '',
                        amount: '',
                      }));
                    }}
                    className="p-1 hover:bg-gray-200 rounded-lg"
                  >
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-5">
            <h3 className="text-sm md:text-base font-bold text-gray-700 mb-3">Apply Against Purchase Invoice</h3>
            {!formState.selectedSupplier ? (
              <p className="text-sm text-gray-400">Select a supplier to load open bills.</p>
            ) : formState.isLoadingInvoices ? (
              <div className="py-6 text-center">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#014582]" />
              </div>
            ) : (
              <div className="space-y-3">
                <select
                  value={formState.invoiceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const inv = formState.openInvoices.find((i) => i.id === id);
                    setFormState((prev) => ({
                      ...prev,
                      invoiceId: id,
                      amount: inv ? String(inv.outstanding) : prev.amount,
                    }));
                  }}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
                >
                  <option value="">Unapplied supplier credit (no invoice yet)</option>
                  {formState.openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} · {formatDate(inv.invoiceDate)} · outstanding {formatCurrency(inv.outstanding)}
                    </option>
                  ))}
                </select>
                {formState.openInvoices.length === 0 && (
                  <p className="text-xs text-amber-600">No open posted invoices for this supplier. You can still issue unapplied credit.</p>
                )}
                {selectedInvoice && (
                  <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                    <div>
                      <p className="text-[10px] uppercase text-gray-400 font-bold">Bill total</p>
                      <p className="text-sm font-semibold">{formatCurrency(selectedInvoice.grandTotal)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-gray-400 font-bold">Paid</p>
                      <p className="text-sm font-semibold text-emerald-600">{formatCurrency(selectedInvoice.paidAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-gray-400 font-bold">Remaining AP</p>
                      <p className="text-sm font-semibold text-amber-600">{formatCurrency(selectedInvoice.outstanding)}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 className="text-sm font-bold text-gray-700 mb-3">Credit Note Details</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Credit Date *</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="date"
                    value={formState.creditDate}
                    onChange={(e) => setFormState((prev) => ({ ...prev, creditDate: e.target.value }))}
                    className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Credit Amount *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">Rs.</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formState.amount}
                    onChange={(e) => setFormState((prev) => ({ ...prev, amount: e.target.value }))}
                    className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Reason Type *</label>
                <select
                  value={formState.reasonType}
                  onChange={(e) => setFormState((prev) => ({ ...prev, reasonType: e.target.value }))}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
                >
                  {REASONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Reason</label>
                <textarea
                  rows={2}
                  placeholder="Why is this credit being issued?"
                  value={formState.reason}
                  onChange={(e) => setFormState((prev) => ({ ...prev, reason: e.target.value }))}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Notes (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Internal notes..."
                  value={formState.notes}
                  onChange={(e) => setFormState((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none resize-none"
                />
              </div>
              {formState.invoiceId && (
                <label className="flex items-start gap-2 text-sm text-gray-700 bg-emerald-50 border border-emerald-100 rounded-lg p-3">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={formState.applyNow}
                    onChange={(e) => setFormState((prev) => ({ ...prev, applyNow: e.target.checked }))}
                  />
                  <span>
                    Apply as credit payment on this bill now
                    {selectedInvoice ? ` (outstanding ${formatCurrency(selectedInvoice.outstanding)})` : ''}.
                    Remaining AP will reduce immediately.
                  </span>
                </label>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 className="text-sm font-bold text-gray-700 mb-3">Summary</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Supplier</span>
                <span className="font-medium text-gray-800">{formState.selectedSupplier?.name || '—'}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Invoice</span>
                <span className="font-medium text-gray-800">{selectedInvoice?.invoiceNumber || 'Unapplied'}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Credit amount</span>
                <span className="font-bold text-[#014582]">{formatCurrency(Number(formState.amount) || 0)}</span>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={closeCreateForm}
              className="flex-1 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={!formState.selectedSupplier || submitting}
              className="flex-1 px-4 py-2.5 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a] shadow-lg shadow-[#014582]/25 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Issue Credit Note
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CreditNoteDetailModal({
  note,
  onClose,
  onApply,
}: {
  note: PurchaseCreditNoteModel;
  onClose: () => void;
  onApply: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-[#014582]/5 to-transparent">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-[#014582]/10 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-[#014582]" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">{note.creditNumber}</h2>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${getStatusColor(note.status)}`}>
                  {note.status}
                </span>
                <span className="text-xs text-gray-400">{formatDate(note.creditDate)}</span>
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-lg bg-gray-50">
              <p className="text-[10px] uppercase text-gray-400 font-bold">Supplier</p>
              <p className="font-semibold text-gray-800">{note.supplierName}</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50">
              <p className="text-[10px] uppercase text-gray-400 font-bold">Invoice</p>
              <p className="font-semibold text-gray-800">{note.purchaseInvoiceNumber || 'Unapplied'}</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50">
              <p className="text-[10px] uppercase text-gray-400 font-bold">Reason</p>
              <p className="font-semibold text-gray-800">{note.reasonType}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#014582]/5">
              <p className="text-[10px] uppercase text-gray-400 font-bold">Credit amount</p>
              <p className="font-bold text-[#014582]">{formatCurrency(note.amount)}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg border border-emerald-100 bg-emerald-50">
              <p className="text-[10px] uppercase text-emerald-700 font-bold">Applied</p>
              <p className="font-bold text-emerald-700">{formatCurrency(note.appliedAmount)}</p>
            </div>
            <div className="p-3 rounded-lg border border-amber-100 bg-amber-50">
              <p className="text-[10px] uppercase text-amber-700 font-bold">Remaining AP credit</p>
              <p className="font-bold text-amber-700">{formatCurrency(note.remainingAmount)}</p>
            </div>
          </div>
          {note.reason && <p className="text-sm text-gray-600">{note.reason}</p>}
          {note.status !== 'Cancelled' && note.remainingAmount > 0.01 && (
            <button
              type="button"
              onClick={onApply}
              className="w-full py-2.5 bg-[#014582] text-white rounded-lg text-sm font-semibold"
            >
              Apply to Invoice
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ApplyCreditModal({
  note,
  invoices,
  invoiceId,
  amount,
  submitting,
  onInvoiceChange,
  onAmountChange,
  onClose,
  onApply,
}: {
  note: PurchaseCreditNoteModel;
  invoices: OpenPurchaseInvoice[];
  invoiceId: string;
  amount: string;
  submitting: boolean;
  onInvoiceChange: (id: string) => void;
  onAmountChange: (v: string) => void;
  onClose: () => void;
  onApply: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-bold text-gray-900">Apply {note.creditNumber}</h2>
          <button type="button" onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">
            Remaining credit {formatCurrency(note.remainingAmount)} for {note.supplierName}
          </p>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Purchase Invoice *</label>
            <select
              value={invoiceId}
              onChange={(e) => onInvoiceChange(e.target.value)}
              className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none bg-gray-50"
            >
              {invoices.length === 0 && <option value="">No open invoices</option>}
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoiceNumber} · due {formatCurrency(inv.outstanding)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Amount to apply *</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">Rs.</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => onAmountChange(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] outline-none"
              />
            </div>
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600">
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || !invoiceId}
              onClick={onApply}
              className="flex-1 py-2.5 bg-[#014582] text-white rounded-lg text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
              Apply Credit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export { PurchaseCreditNotesPage };

export default function PurchaseCreditNotesPageRoute() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-gray-400">Loading credit notes…</div>}>
      <PurchaseCreditNotesPage />
    </Suspense>
  );
}
