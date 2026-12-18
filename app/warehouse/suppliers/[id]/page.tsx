'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { DocumentNumberLink } from '@/lib/document-links';
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  MapPin,
  Tag,
  DollarSign,
  FileText,
  CreditCard,
  Clock,
  Printer,
  Edit,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  ShoppingBag,
  ArrowUpRight,
  ArrowDownLeft,
  RotateCcw
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import InstallmentAccountSummary from '@/components/installments/InstallmentAccountSummary';
import { loadPdfBranding, type PdfBranding } from '@/lib/pdf-branding';
import { SupplierApLedgerReport } from '@/components/suppliers/SupplierApLedgerReport';

export default function SupplierDetailPage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();

  const [supplier, setSupplier] = useState<any>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'orders' | 'expenses' | 'ledger' | 'invoices' | 'payments' | 'returns' | 'credits'
  >('orders');
  const [branding, setBranding] = useState<PdfBranding | null>(null);
  const [printing, setPrinting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const fetchSupplierData = async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);

      // Backend mount is /api/warehouse/supplier (singular)
      const [supRes, ledgerRes] = await Promise.all([
        apiClient.get('/api/warehouse/supplier/' + id).catch((e) => {
          console.error('Supplier fetch error:', e);
          return null;
        }),
        apiClient.get('/api/warehouse/supplier/' + id + '/ledger').catch((e) => {
          console.error('Supplier ledger fetch error:', e);
          return null;
        })
      ]);

      let supObj = null;
      if (supRes?.success) {
        const raw = supRes.data;
        // Backend: { success, data: { ...supplier, stats } }
        // apiClient may nest once more as response.data
        supObj = raw?.data?.supplier || raw?.supplier || raw?.data || raw;
        if (supObj && typeof supObj === 'object' && Array.isArray(supObj) === false) {
          // ok
        } else {
          supObj = null;
        }
      }

      let ledgerObj = null;
      if (ledgerRes?.success) {
        const rawLedger = ledgerRes.data;
        ledgerObj = rawLedger?.data || rawLedger;
      }

      if (!supObj && ledgerObj?.supplier) {
        supObj = ledgerObj.supplier;
      }

      if (supObj && (supObj.id || supObj._id || supObj.name)) {
        setSupplier(supObj);
        if (ledgerObj) {
          setLedgerData(ledgerObj);
        }
      } else {
        const msg =
          (!supRes?.success && supRes?.message) ||
          (!ledgerRes?.success && ledgerRes?.message) ||
          'Supplier details could not be found.';
        setError(msg);
      }
    } catch (err: any) {
      console.error('Error fetching supplier detail:', err);
      setError(err.message || 'Failed to load supplier details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSupplierData();
  }, [id]);

  useEffect(() => {
    loadPdfBranding()
      .then((value) => setBranding(value))
      .catch(() => setBranding(null));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[450px]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#014582] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-gray-500 font-medium">Loading Supplier Ledger & Financial Accounts...</p>
        </div>
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="p-8 text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-red-50 text-red-600">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-bold text-gray-800">{error || 'Supplier Not Found'}</h2>
        <div>
          <Link
            href="/warehouse/suppliers"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#014582] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Suppliers List
          </Link>
        </div>
      </div>
    );
  }

  const ledger = ledgerData?.ledger || [];
  const purchaseOrders = ledgerData?.purchaseOrders || [];
  const expenses = ledgerData?.expenses || [];
  const totals = ledgerData?.totals || { localBalance: supplier.balance || supplier.currentBalance || 0 };

  const invoices = ledger.filter((l: any) => l.documentType === 'Purchase Invoice');
  const payments = ledger.filter((l: any) => l.documentType === 'Payment');
  const returns = ledger.filter((l: any) => l.documentType === 'Purchase Return');
  const creditNotes = ledger.filter((l: any) => l.documentType === 'Credit Note');

  const totalInvoiced = invoices.reduce((acc: number, curr: any) => acc + (curr.localAmount || 0), 0);
  const totalPaid = payments.reduce((acc: number, curr: any) => acc + (curr.localAmount || 0), 0);
  const totalReturned = returns.reduce((acc: number, curr: any) => acc + (curr.localAmount || 0), 0);
  const totalCredits = creditNotes.reduce((acc: number, curr: any) => acc + (curr.localAmount || 0), 0);
  const unappliedCredit = totals.unappliedCredit ?? creditNotes.reduce((acc: number, curr: any) => acc + (curr.remainingAmount || 0), 0);
  const orderValue = totals.purchaseOrderValue ?? purchaseOrders.reduce((acc: number, row: any) => acc + (Number(row.amount) || 0), 0);
  const expenseValue = totals.expenseValue ?? expenses.reduce((acc: number, row: any) => acc + (Number(row.amount) || 0), 0);

  const statusTone = (value?: string | null) => {
    const normalized = String(value || '').toLowerCase();
    if (normalized.includes('cancel') || normalized.includes('reject')) return 'bg-rose-100 text-rose-700';
    if (normalized.includes('paid') || normalized.includes('posted') || normalized.includes('approved') || normalized.includes('complete') || normalized.includes('receiv')) {
      return 'bg-emerald-100 text-emerald-700';
    }
    if (normalized.includes('draft') || normalized.includes('pending') || normalized.includes('sent')) return 'bg-blue-100 text-blue-700';
    return 'bg-gray-100 text-gray-700';
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      let nextBranding = branding;
      if (!nextBranding) {
        try {
          nextBranding = await loadPdfBranding();
          setBranding(nextBranding);
        } catch {
          nextBranding = null;
        }
      }
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      if (!reportRef.current) return;
      const win = window.open('', '_blank', 'width=900,height=1200');
      if (!win) return;
      win.document.open();
      win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Supplier Ledger Statement</title>
<style>
  @page { size: A4; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  img { max-width: 100%; }
  table { page-break-inside: auto; }
  tr { page-break-inside: avoid; page-break-after: auto; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
</style>
</head>
<body>${reportRef.current.outerHTML}</body>
</html>`);
      win.document.close();
      win.focus();
      const triggerPrint = () => {
        try {
          win.print();
        } catch {
          /* ignore */
        }
      };
      const imgs = Array.from(win.document.images || []);
      if (imgs.length === 0) {
        setTimeout(triggerPrint, 400);
      } else {
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                if (img.complete) return resolve();
                img.onload = () => resolve();
                img.onerror = () => resolve();
                setTimeout(() => resolve(), 1500);
              })
          )
        );
        setTimeout(triggerPrint, 200);
      }
    } finally {
      setTimeout(() => setPrinting(false), 800);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Navigation */}
      <div className="flex items-center justify-between">
        <Link
          href="/warehouse/suppliers"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#014582] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Suppliers Master List
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchSupplierData}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-gray-200 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            onClick={handlePrint}
            disabled={printing}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-gray-200 transition-colors disabled:opacity-60"
          >
            <Printer className="w-3.5 h-3.5" />
            {printing ? 'Preparing…' : 'Print AP Ledger'}
          </button>
        </div>
      </div>

      {/* Supplier Profile Header Card */}
      <div className="bg-gradient-to-r from-[#00274d] via-[#014582] to-slate-900 rounded-2xl p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 uppercase tracking-wider">
                Supplier Profile
              </span>
              <span className={'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ' + 
                (supplier.status === 'Active' || supplier.isActive !== false ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300')}>
                {supplier.status || 'Active'}
              </span>
              {supplier.code && (
                <span className="text-xs text-white/70 font-mono">Code: {supplier.code}</span>
              )}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">{supplier.name || supplier.companyName}</h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-white/80">
              {supplier.contactPerson && (
                <span className="flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-white/60" />
                  Contact: {supplier.contactPerson}
                </span>
              )}
              {supplier.email && (
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-white/60" />
                  {supplier.email}
                </span>
              )}
              {supplier.phone && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-white/60" />
                  {supplier.phone}
                </span>
              )}
              {supplier.taxNumber && (
                <span className="flex items-center gap-1 font-mono text-[11px] bg-white/10 px-2 py-0.5 rounded">
                  NTN: {supplier.taxNumber}
                </span>
              )}
            </div>
          </div>

          {/* Key Metric Highlights */}
          <div className="grid grid-cols-2 gap-3 min-w-[280px]">
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/15">
              <div className="text-[10px] uppercase font-bold text-white/70">Remaining AP</div>
              <div className="text-lg font-black text-rose-300">
                Rs. {(totals.localBalance || 0).toLocaleString()}
              </div>
              <div className="text-[10px] text-sky-200 mt-1">
                Unapplied credit Rs. {Number(unappliedCredit || 0).toLocaleString()}
              </div>
            </div>
            <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/15">
              <div className="text-[10px] uppercase font-bold text-white/70">Payment Terms</div>
              <div className="text-sm font-bold text-white mt-1">
                {supplier.paymentTerms || 'Net 30'}
              </div>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4 mt-6 pt-6 border-t border-white/15">
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Purchase Orders</div>
            <div className="text-sm font-bold text-white">{purchaseOrders.length}</div>
            <div className="text-[10px] text-white/50">Rs. {Number(orderValue || 0).toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Expenses</div>
            <div className="text-sm font-bold text-violet-200">{expenses.length}</div>
            <div className="text-[10px] text-white/50">Rs. {Number(expenseValue || 0).toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Total Purchases (Debit)</div>
            <div className="text-sm font-bold text-white">Rs. {totalInvoiced.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Payments Made</div>
            <div className="text-sm font-bold text-emerald-300">Rs. {totalPaid.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Purchase Returns</div>
            <div className="text-sm font-bold text-amber-300">Rs. {totalReturned.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Credit Notes</div>
            <div className="text-sm font-bold text-sky-300">Rs. {totalCredits.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/60 font-semibold uppercase">Remaining AP</div>
            <div className="text-sm font-bold text-white">Rs. {(totals.localBalance || 0).toLocaleString()}</div>
          </div>
        </div>
      </div>

      <InstallmentAccountSummary
        side="supplier"
        partyId={id}
        formatCurrency={(n) =>
          `Rs. ${Number(n || 0).toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`
        }
      />

      {/* Main Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-4 pt-2 rounded-xl border overflow-x-auto">
        <button
          onClick={() => setActiveTab('orders')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'orders' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <ShoppingBag className="w-4 h-4" />
          Purchase Orders ({purchaseOrders.length})
        </button>
        <button
          onClick={() => setActiveTab('expenses')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'expenses' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <DollarSign className="w-4 h-4" />
          Expenses ({expenses.length})
        </button>
        <button
          onClick={() => setActiveTab('ledger')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'ledger' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <FileText className="w-4 h-4" />
          Payables Ledger ({ledger.length})
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'invoices' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <ShoppingBag className="w-4 h-4" />
          Purchase Invoices ({invoices.length})
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'payments' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <CreditCard className="w-4 h-4" />
          Payments Made ({payments.length})
        </button>
        <button
          onClick={() => setActiveTab('returns')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'returns' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <RotateCcw className="w-4 h-4" />
          Returns ({returns.length})
        </button>
        <button
          onClick={() => setActiveTab('credits')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'credits' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <FileText className="w-4 h-4" />
          Credit Notes ({creditNotes.length})
        </button>
        <button
          onClick={() => setActiveTab('overview')}
          className={'px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-2 ' +
            (activeTab === 'overview' ? 'border-[#014582] text-[#014582]' : 'border-transparent text-gray-500 hover:text-gray-800')}
        >
          <Building2 className="w-4 h-4" />
          Supplier Info
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Purchase Orders</h3>
              <p className="text-xs text-gray-500">
                Orders raised against this supplier. Open a number to go to Purchase Orders.
              </p>
            </div>
            <div className="text-xs font-bold text-gray-700">
              Order value:{' '}
              <span className="text-[#014582]">Rs. {Number(orderValue || 0).toLocaleString()}</span>
            </div>
          </div>
          {purchaseOrders.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">No purchase orders found for this supplier.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b">
                    <th className="p-3">Date</th>
                    <th className="p-3">Order #</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Expected</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {purchaseOrders.map((order: any) => (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="p-3 text-gray-600">
                        {order.orderDate ? new Date(order.orderDate).toLocaleDateString() : '—'}
                      </td>
                      <td className="p-3">
                        <DocumentNumberLink
                          side="supplier"
                          documentType="Purchase Order"
                          documentNumber={order.orderNumber}
                          className="font-mono font-bold text-[#014582]"
                        />
                      </td>
                      <td className="p-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusTone(order.status)}`}>
                          {order.status || '—'}
                        </span>
                      </td>
                      <td className="p-3 text-gray-600">
                        {order.expectedDeliveryDate
                          ? new Date(order.expectedDeliveryDate).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="p-3 text-right font-bold text-gray-900">
                        Rs. {Number(order.amount || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'expenses' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Expenses (Accounting)</h3>
              <p className="text-xs text-gray-500">
                Expense vouchers where this supplier is the vendor. Open a number to go to Expenses.
              </p>
            </div>
            <div className="text-xs font-bold text-gray-700">
              Expense total:{' '}
              <span className="text-violet-700">Rs. {Number(expenseValue || 0).toLocaleString()}</span>
            </div>
          </div>
          {expenses.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">No expenses linked to this supplier.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b">
                    <th className="p-3">Date</th>
                    <th className="p-3">Expense #</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Account</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {expenses.map((expense: any) => (
                    <tr key={expense.id} className="hover:bg-gray-50">
                      <td className="p-3 text-gray-600">
                        {expense.date ? new Date(expense.date).toLocaleDateString() : '—'}
                      </td>
                      <td className="p-3">
                        <DocumentNumberLink
                          side="supplier"
                          documentType="Expense"
                          documentNumber={expense.expenseNumber}
                          className="font-mono font-bold text-violet-700"
                        />
                      </td>
                      <td className="p-3 text-gray-800">{expense.expenseType || '—'}</td>
                      <td className="p-3 text-gray-600">
                        {[expense.accountCode, expense.accountName].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="p-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusTone(expense.status)}`}>
                          {expense.status || '—'}
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold text-gray-900">
                        Rs. {Number(expense.amount || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Supplier Statement / AP Ledger</h3>
              <p className="text-xs text-gray-500">Chronological transaction history with running balance</p>
            </div>
            <div className="text-xs font-bold text-gray-700">
              Net Payable:{' '}
              <span className="text-[#014582]">
                Rs. {(totals.localBalance || 0).toLocaleString()}
              </span>
            </div>
          </div>

          {ledger.length === 0 ? (
            <div className="p-12 text-center text-gray-500">
              <Clock className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-medium">No ledger records found for this supplier.</p>
              <p className="text-xs text-gray-400 mt-1">Purchase invoices and payment vouchers will be listed here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b border-gray-200">
                    <th className="p-3">Date</th>
                    <th className="p-3">Doc #</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Direction</th>
                    <th className="p-3 text-right">Debit (Purchase)</th>
                    <th className="p-3 text-right">Credit (Paid/Return/CN)</th>
                    <th className="p-3 text-right font-black">Running Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 font-medium">
                  {ledger.map((row: any, idx: number) => {
                    const isDebit = row.direction === 'debit';
                    return (
                      <tr key={row.documentId || idx} className="hover:bg-blue-50/50 transition-colors">
                        <td className="p-3 whitespace-nowrap text-gray-600">
                          {row.date ? new Date(row.date).toLocaleDateString() : '-'}
                        </td>
                        <td className="p-3">
                          <DocumentNumberLink
                            side="supplier"
                            documentType={row.documentType}
                            documentNumber={row.documentNumber}
                            className="font-mono font-bold text-[#014582]"
                          />
                        </td>
                        <td className="p-3 font-semibold text-gray-800">{row.documentType}</td>
                        <td className="p-3">
                          <span className={'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ' +
                            (isDebit ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800')}>
                            {row.direction}
                          </span>
                        </td>
                        <td className="p-3 text-right font-bold text-gray-900">
                          {isDebit ? 'Rs. ' + row.localAmount.toLocaleString() : '-'}
                        </td>
                        <td className="p-3 text-right font-bold text-emerald-600">
                          {!isDebit ? 'Rs. ' + row.localAmount.toLocaleString() : '-'}
                        </td>
                        <td className="p-3 text-right font-black text-[#014582] bg-blue-50/30">
                          Rs. {(row.localBalance || 0).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                    <td colSpan={4} className="p-3 text-right uppercase text-[10px] text-gray-600">Totals:</td>
                    <td className="p-3 text-right font-bold text-gray-900">
                      Rs. {totalInvoiced.toLocaleString()}
                    </td>
                    <td className="p-3 text-right font-bold text-emerald-600">
                      Rs. {(totalPaid + totalReturned + totalCredits).toLocaleString()}
                    </td>
                    <td className="p-3 text-right font-black text-[#014582]">
                      Rs. {(totals.localBalance || 0).toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'invoices' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 font-bold text-sm text-gray-800">
            Purchase Invoices ({invoices.length})
          </div>
          {invoices.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">No purchase invoices found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b">
                    <th className="p-3">Date</th>
                    <th className="p-3">Invoice #</th>
                    <th className="p-3">Direction</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {invoices.map((inv: any, idx: number) => (
                    <tr key={inv.documentId || idx} className="hover:bg-gray-50">
                      <td className="p-3 text-gray-600">{inv.date ? new Date(inv.date).toLocaleDateString() : '-'}</td>
                      <td className="p-3">
                        <DocumentNumberLink
                          side="supplier"
                          documentType="Purchase Invoice"
                          documentNumber={inv.documentNumber}
                          className="font-mono font-bold text-[#014582]"
                        />
                      </td>
                      <td className="p-3 capitalize">{inv.direction}</td>
                      <td className="p-3 text-right font-bold text-gray-900">Rs. {inv.localAmount?.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 font-bold text-sm text-gray-800">
            Payments Made ({payments.length})
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">No payment records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b">
                    <th className="p-3">Date</th>
                    <th className="p-3">Payment #</th>
                    <th className="p-3">Type</th>
                    <th className="p-3 text-right">Amount Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {payments.map((p: any, idx: number) => (
                    <tr key={p.documentId || idx} className="hover:bg-gray-50">
                      <td className="p-3 text-gray-600">{p.date ? new Date(p.date).toLocaleDateString() : '-'}</td>
                      <td className="p-3">
                        <DocumentNumberLink
                          side="supplier"
                          documentType="Payment"
                          documentNumber={p.documentNumber}
                          className="font-mono font-bold text-emerald-700"
                        />
                      </td>
                      <td className="p-3">{p.documentType}</td>
                      <td className="p-3 text-right font-bold text-emerald-600">Rs. {p.localAmount?.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'returns' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 font-bold text-sm text-gray-800">
            Purchase Returns ({returns.length})
          </div>
          {returns.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">No purchase returns recorded.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b">
                    <th className="p-3">Date</th>
                    <th className="p-3">Return #</th>
                    <th className="p-3 text-right">Return Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {returns.map((ret: any, idx: number) => (
                    <tr key={ret.documentId || idx} className="hover:bg-gray-50">
                      <td className="p-3 text-gray-600">{ret.date ? new Date(ret.date).toLocaleDateString() : '-'}</td>
                      <td className="p-3">
                        <DocumentNumberLink
                          side="supplier"
                          documentType="Purchase Return"
                          documentNumber={ret.documentNumber}
                          className="font-mono font-bold text-amber-700"
                        />
                      </td>
                      <td className="p-3 text-right font-bold text-amber-600">Rs. {ret.localAmount?.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'credits' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50 font-bold text-sm text-gray-800">
            Credit Notes ({creditNotes.length}) · Unapplied Rs. {Number(unappliedCredit || 0).toLocaleString()}
          </div>
          {creditNotes.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">No supplier credit notes recorded.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b">
                    <th className="p-3">Date</th>
                    <th className="p-3">Credit #</th>
                    <th className="p-3 text-right">Issued</th>
                    <th className="p-3 text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {creditNotes.map((cn: any, idx: number) => (
                    <tr key={cn.documentId || idx} className="hover:bg-gray-50">
                      <td className="p-3 text-gray-600">{cn.date ? new Date(cn.date).toLocaleDateString() : '-'}</td>
                      <td className="p-3">
                        <DocumentNumberLink
                          side="supplier"
                          documentType="Credit Note"
                          documentNumber={cn.documentNumber}
                          className="font-mono font-bold text-sky-700"
                        />
                      </td>
                      <td className="p-3 text-right font-bold text-sky-600">Rs. {cn.localAmount?.toLocaleString()}</td>
                      <td className="p-3 text-right font-bold text-amber-600">Rs. {Number(cn.remainingAmount || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Company Details */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 shadow-sm">
            <h3 className="text-sm font-bold text-gray-900 border-b pb-2 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#014582]" />
              Supplier & Company Profile
            </h3>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-gray-500 block">Supplier Name</span>
                <span className="font-bold text-gray-800">{supplier.name}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Company Name</span>
                <span className="font-bold text-gray-800">{supplier.companyName || supplier.name}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Supplier Code</span>
                <span className="font-bold text-gray-800 font-mono">{supplier.code || 'N/A'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Contact Person</span>
                <span className="font-bold text-gray-800">{supplier.contactPerson || 'N/A'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Email Address</span>
                <span className="font-bold text-gray-800">{supplier.email || 'N/A'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Phone Number</span>
                <span className="font-bold text-gray-800">{supplier.phone || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* Tax & Payment Policy */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 shadow-sm">
            <h3 className="text-sm font-bold text-gray-900 border-b pb-2 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[#014582]" />
              Tax & Financial Terms
            </h3>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-gray-500 block">NTN / Tax ID</span>
                <span className="font-bold text-gray-800">{supplier.taxNumber || 'N/A'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Payment Terms</span>
                <span className="font-bold text-gray-800">{supplier.paymentTerms || 'Net 30'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Currency</span>
                <span className="font-bold text-gray-800">{supplier.currency?.code || 'PKR'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Category</span>
                <span className="font-bold text-gray-800">{supplier.category || 'Standard'}</span>
              </div>
            </div>
          </div>

          {/* Address Information */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 shadow-sm md:col-span-2">
            <h3 className="text-sm font-bold text-gray-900 border-b pb-2 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#014582]" />
              Physical Address
            </h3>
            <div className="bg-gray-50 p-3 rounded-lg border text-xs">
              <p className="text-gray-700 font-medium">
                {supplier.address || supplier.street || 'No street address specified'}
              </p>
              <p className="text-gray-600 mt-1">
                {[supplier.city, supplier.state, supplier.postalCode, supplier.country].filter(Boolean).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}

      <div
        aria-hidden
        style={{
          position: 'fixed',
          left: '-10000px',
          top: 0,
          width: '210mm',
          background: '#fff',
          pointerEvents: 'none',
        }}
      >
        <SupplierApLedgerReport
          ref={reportRef}
          branding={branding}
          supplier={supplier}
          ledger={ledger}
          totals={{ ...totals, unappliedCredit }}
          totalInvoiced={totalInvoiced}
          totalPaid={totalPaid}
          totalReturned={totalReturned}
          totalCredits={totalCredits}
          currencySymbol={supplier?.currency?.symbol || 'Rs.'}
        />
      </div>
    </div>
  );
}
