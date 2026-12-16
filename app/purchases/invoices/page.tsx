'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft, Search, Plus, Eye, Receipt, Users,
  ChevronDown, ChevronLeft, ChevronRight, Loader2,
  X, AlertCircle, CheckCircle, Clock,
  DollarSign, Calendar, FileText,
  RefreshCw, Trash2, Package, ShoppingBag,
  Check, AlertTriangle,
  Ban, Filter, PlusCircle, MinusCircle,
  Building2, User, Phone, Mail,
  Send, Truck, CalendarDays, IndianRupee,
  Percent, Box, Warehouse, ClipboardList,
  ShoppingCart, Store, CreditCard, Banknote,
  CircleCheck, CircleX, CircleAlert,
  Edit3, File, Printer, Download,
  List, Save, SendHorizontal, CreditCard as CreditCardIcon,
  ReceiptText, ReceiptIndianRupee, Receipt as ReceiptIcon
} from 'lucide-react';
import { purchaseInvoiceService, PurchaseInvoiceModel, PurchaseInvoiceStats } from '../../api/purchaseinvoice/route';
import PortalActionsMenu from '../../components/purchases/PortalActionsMenu';
import CreatePaymentFromInvoiceModal from '../../components/purchases/CreatePaymentFromInvoiceModal';
import ConfirmationModal from '../../components/purchases-invoices/ConfirmationModal';
import PDFService from '../../../lib/pdf-service';
import EmailService from '../../../lib/email-service';
import { useModulePageVisible } from '../../../components/ModuleViewHost';

// ─── MAIN PAGE ──────────────────────────────────────────────────

function PurchaseInvoicesPageInner() {
  const routedSearch = useSearchParams().get('search') || '';
  const router = useRouter();
  const isPageVisible = useModulePageVisible();
  const [invoices, setInvoices] = useState<PurchaseInvoiceModel[]>([]);
  const [filteredInvoices, setFilteredInvoices] = useState<PurchaseInvoiceModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState(routedSearch);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0,
    hasNext: false,
    hasPrev: false
  });
  const [stats, setStats] = useState<PurchaseInvoiceStats>({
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
  });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [invoiceToActOn, setInvoiceToActOn] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [createPaymentInvoice, setCreatePaymentInvoice] = useState<PurchaseInvoiceModel | null>(null);

  const statusOptions = ['all', 'Draft', 'Posted', 'Partially Paid', 'Paid', 'Cancelled'];
  const paymentOptions = ['all', 'Unpaid', 'Partial', 'Paid'];
  const searchInputRef = useRef<HTMLInputElement>(null);
  const initialLoadDone = useRef(false);

  // ─── Fetch Invoices ──────────────────────────────────────────

  const fetchInvoices = useCallback(async (resetPage = true) => {
    setLoading(true);
    try {
      const page = resetPage ? 1 : pagination.page;
      const response = await purchaseInvoiceService.getInvoices({
        page,
        limit: pagination.limit,
        search: searchTerm || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        paymentStatus: paymentFilter !== 'all' ? paymentFilter : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      setInvoices(response.data || []);
      setFilteredInvoices(response.data || []);
      setPagination(response.pagination);
      if (response.stats) {
        setStats(response.stats);
      }
    } catch (error: any) {
      console.error('Failed to fetch invoices:', error);
      alert(error.message || 'Failed to load purchase invoices');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter, paymentFilter, fromDate, toDate, pagination.page, pagination.limit]);

  // ─── Load More ──────────────────────────────────────────────

  const loadMore = useCallback(async () => {
    if (!pagination.hasNext || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = pagination.page + 1;
      const response = await purchaseInvoiceService.getInvoices({
        page: nextPage,
        limit: pagination.limit,
        search: searchTerm || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        paymentStatus: paymentFilter !== 'all' ? paymentFilter : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      setInvoices(prev => [...prev, ...(response.data || [])]);
      setFilteredInvoices(prev => [...prev, ...(response.data || [])]);
      setPagination(response.pagination);
    } catch (error) {
      console.error('Failed to load more invoices:', error);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination.hasNext, pagination.page, pagination.limit, searchTerm, statusFilter, paymentFilter, fromDate, toDate]);

  // ─── Apply Local Filters ────────────────────────────────────

  useEffect(() => {
    const filtered = invoices.filter(item => {
      if (selectedFilter !== 'all' && item.invoiceStatus !== selectedFilter) {
        return false;
      }
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matches = item.invoiceNumber.toLowerCase().includes(query) ||
          item.supplierName.toLowerCase().includes(query) ||
          (item.supplierInvoiceNo?.toLowerCase().includes(query) || false) ||
          (item.purchaseOrderNumber?.toLowerCase().includes(query) || false);
        if (!matches) return false;
      }
      return true;
    });
    setFilteredInvoices(filtered);
  }, [invoices, selectedFilter, searchTerm]);

  // ─── Initial Fetch ──────────────────────────────────────────

  useEffect(() => {
    fetchInvoices(true).finally(() => {
      initialLoadDone.current = true;
    });
  }, []);

  // The list stays mounted while you work on an invoice page — refresh it when you come back.
  useEffect(() => {
    if (isPageVisible && initialLoadDone.current) {
      fetchInvoices(true);
    }
  }, [isPageVisible]);

  // ─── Search ──────────────────────────────────────────────────

  const handleSearch = (query: string) => {
    setSearchTerm(query);
    fetchInvoices(true);
  };

  const clearSearch = () => {
    setSearchTerm('');
    fetchInvoices(true);
  };

  // ─── Filter Changes ──────────────────────────────────────────

  const handleStatusFilterChange = (filter: string) => {
    setStatusFilter(filter);
    fetchInvoices(true);
  };

  const handlePaymentFilterChange = (filter: string) => {
    setPaymentFilter(filter);
    fetchInvoices(true);
  };

  const handleFilterChange = (filter: string) => {
    setSelectedFilter(filter);
  };

  const handleDateFilter = () => {
    fetchInvoices(true);
  };

  const handleRefresh = () => {
    fetchInvoices(true);
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, page }));
    fetchInvoices(false);
  };

  // ─── Invoice Actions ─────────────────────────────────────────

  const handleCancelInvoice = async () => {
    if (!invoiceToActOn) return;
    setSubmitting(true);
    try {
      await purchaseInvoiceService.cancelInvoice(invoiceToActOn, cancelReason || 'Cancelled by user');
      setShowCancelConfirm(false);
      setInvoiceToActOn(null);
      setCancelReason('');
      fetchInvoices(true);
    } catch (error: any) {
      console.error('Failed to cancel invoice:', error);
      alert(error.message || 'Failed to cancel invoice');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteInvoice = async () => {
    if (!invoiceToActOn) return;
    setSubmitting(true);
    try {
      await purchaseInvoiceService.deleteInvoice(invoiceToActOn);
      setShowDeleteConfirm(false);
      setInvoiceToActOn(null);
      fetchInvoices(true);
    } catch (error: any) {
      console.error('Failed to delete invoice:', error);
      alert(error.message || 'Failed to delete invoice');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Open invoice page ───────────────────────────────────────

  const openInvoice = (invoice: PurchaseInvoiceModel) => {
    router.push(`/purchases/invoices/${invoice.id}`);
  };

  const handleInvoiceAction = (action: string, invoice: PurchaseInvoiceModel) => {
    switch (action) {
      case 'view':
      case 'edit':
        openInvoice(invoice);
        break;
      case 'print':
        void handleDownloadInvoicePDF(invoice, true);
        break;
      case 'downloadPdf':
        void handleDownloadInvoicePDF(invoice);
        break;
      case 'send':
        void handleSendInvoiceEmail(invoice);
        break;
      case 'cancel':
        setInvoiceToActOn(invoice.id);
        setShowCancelConfirm(true);
        break;
      case 'delete':
        setInvoiceToActOn(invoice.id);
        setShowDeleteConfirm(true);
        break;
      case 'createPayment':
        setCreatePaymentInvoice(invoice);
        break;
      default:
        break;
    }
  };

  // ─── Download Invoice PDF ──────────────────────────────────────

  const handleDownloadInvoicePDF = async (invoice: PurchaseInvoiceModel, print = false) => {
    const loadDocument = async () => ({
      kind: 'invoice' as const,
      data: await purchaseInvoiceService.getInvoiceById(invoice.id),
    });
    try {
      if (print) {
        await PDFService.printPurchaseDocumentPDF(loadDocument);
      } else {
        await PDFService.downloadPurchaseDocumentPDF(await loadDocument());
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to generate purchase invoice PDF');
    }
  };

  // ─── Send Invoice Email ─────────────────────────────────────────

  const handleSendInvoiceEmail = async (invoice: PurchaseInvoiceModel) => {
    setSubmitting(true);
    try {
      // Invoice might not have supplier email, so we need to check
      if (!invoice.supplierEmail) {
        alert('Supplier email is not available for this invoice. Please add supplier email first.');
        return;
      }

      const data = await purchaseInvoiceService.getInvoiceById(invoice.id);
      const pdfBlob = await PDFService.generatePurchaseDocumentPDFBlob({ kind: 'invoice', data });
      await EmailService.sendInvoiceEmail(invoice, pdfBlob);
      
      alert('Invoice sent successfully!');
    } catch (error: any) {
      console.error('Failed to send invoice email:', error);
      alert(error.message || 'Failed to send invoice email');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Helper Functions ──────────────────────────────────────

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Draft': return 'bg-orange-100 text-orange-700';
      case 'Posted': return 'bg-blue-100 text-blue-700';
      case 'Partially Paid': return 'bg-purple-100 text-purple-700';
      case 'Paid': return 'bg-green-100 text-green-700';
      case 'Cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };


  const formatCurrency = (amount: number | undefined | null) => {
    if (amount === undefined || amount === null) return 'Rs. 0.00';
    return `Rs. ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  // ─── RENDER ──────────────────────────────────────────────────

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/warehouse/dashboard" className="p-2 hover:bg-gray-100 rounded-lg transition-all">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </Link>
          <h2 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Receipt className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
            Purchase Invoices
            <span className="text-xs md:text-sm font-normal text-gray-400 ml-1 md:ml-2">
              ({pagination.total} invoices)
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-2 md:gap-3">
          <button
            onClick={handleRefresh}
            className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-[#014582] transition-all"
            title="Refresh"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => router.push('/purchases/invoices/new?source=manual')}
            className="flex items-center gap-1 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 border border-[#014582] text-[#014582] rounded-lg text-xs md:text-sm font-semibold hover:bg-[#014582]/5 transition-all"
          >
            <Edit3 className="w-4 h-4" />
            <span className="hidden sm:inline">Manual Invoice</span>
            <span className="sm:hidden">Manual</span>
          </button>
          <button
            onClick={() => router.push('/purchases/invoices/new')}
            className="flex items-center gap-1 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all shadow-lg shadow-[#014582]/25"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Create Invoice</span>
            <span className="sm:hidden">Create</span>
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 md:gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
          <p className="text-[10px] md:text-xs text-gray-400 font-medium">Today</p>
          <p className="text-lg md:text-xl font-bold text-gray-800 mt-0.5 md:mt-1">{stats.todayCount}</p>
          <p className="text-xs md:text-sm font-semibold text-purple-600">{formatCurrency(stats.todayAmount)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
          <p className="text-[10px] md:text-xs text-gray-400 font-medium">Month</p>
          <p className="text-lg md:text-xl font-bold text-blue-600 mt-0.5 md:mt-1">{stats.monthCount}</p>
          <p className="text-xs md:text-sm font-semibold text-purple-600">{formatCurrency(stats.monthAmount)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
          <p className="text-[10px] md:text-xs text-gray-400 font-medium">Outstanding</p>
          <p className="text-lg md:text-xl font-bold text-orange-600 mt-0.5 md:mt-1">{formatCurrency(stats.totalOutstanding)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
          <p className="text-[10px] md:text-xs text-gray-400 font-medium">Draft</p>
          <p className="text-lg md:text-xl font-bold text-orange-600 mt-0.5 md:mt-1">{stats.draft}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
          <p className="text-[10px] md:text-xs text-gray-400 font-medium">Posted</p>
          <p className="text-lg md:text-xl font-bold text-blue-600 mt-0.5 md:mt-1">{stats.posted}</p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 md:gap-4">
          <div className="flex-1 min-w-[150px] md:min-w-[200px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search invoices..."
              value={searchTerm}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full pl-8 md:pl-9 pr-3 md:pr-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
            />
            {searchTerm && (
              <button onClick={clearSearch} className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2">
                <X className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 hover:text-gray-600" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-3">
            <div className="relative flex-1 sm:flex-none min-w-[100px]">
              <select
                value={statusFilter}
                onChange={(e) => handleStatusFilterChange(e.target.value)}
                className="appearance-none w-full px-3 md:px-4 py-1.5 md:py-2 pr-8 md:pr-10 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
              >
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 pointer-events-none" />
            </div>

            <div className="relative flex-1 sm:flex-none min-w-[100px]">
              <select
                value={paymentFilter}
                onChange={(e) => handlePaymentFilterChange(e.target.value)}
                className="appearance-none w-full px-3 md:px-4 py-1.5 md:py-2 pr-8 md:pr-10 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
              >
                {paymentOptions.map((status) => (
                  <option key={status} value={status}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 pointer-events-none" />
            </div>

            <div className="flex flex-wrap items-center gap-1 md:gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2 md:px-3 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50 w-[120px] md:w-auto"
              />
              <span className="text-gray-400 text-xs md:text-sm hidden xs:inline">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2 md:px-3 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50 w-[120px] md:w-auto"
              />
              <button
                onClick={handleDateFilter}
                className="px-3 md:px-4 py-1.5 md:py-2 bg-[#014582]/10 text-[#014582] rounded-lg text-xs md:text-sm font-semibold hover:bg-[#014582]/20 transition-all"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Status Quick Filters */}
      <div className="flex flex-wrap gap-1.5 md:gap-2">
        {['all', 'Draft', 'Posted', 'Partially Paid', 'Paid', 'Cancelled'].map((filter) => (
          <button
            key={filter}
            onClick={() => handleFilterChange(filter)}
            className={`px-2.5 md:px-3 py-1 md:py-1.5 rounded-full text-[10px] md:text-xs font-semibold transition-all ${
              selectedFilter === filter
                ? 'bg-[#014582] text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {filter === 'Partially Paid' ? 'Partial' : filter.charAt(0).toUpperCase() + filter.slice(1)}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs md:text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Invoice</th>
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider hidden sm:table-cell">Supplier</th>
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Total</th>
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider hidden md:table-cell">Outstanding</th>
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider hidden lg:table-cell">Date</th>
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 md:py-12">
                    <Loader2 className="w-6 h-6 md:w-8 md:h-8 mx-auto text-[#014582] animate-spin" />
                    <p className="mt-2 text-xs md:text-sm text-gray-500">Loading purchase invoices...</p>
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 md:py-12 text-gray-400">
                    <Receipt className="w-8 h-8 md:w-12 md:h-12 mx-auto mb-2 md:mb-3 text-gray-300" />
                    <p className="text-sm md:text-lg font-medium text-gray-500">No purchase invoices found</p>
                    <p className="text-xs md:text-sm text-gray-400">Try adjusting your search or filters</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((invoice) => (
                  <tr key={invoice.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                    <td className="px-3 md:px-6 py-2 md:py-3">
                      <div>
                        <p className="font-medium text-[#014582] text-xs md:text-sm">
                          {invoice.invoiceNumber}
                          {invoice.invoiceType === 'Manual' && (
                            <span className="ml-2 align-middle text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                              Manual
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] md:text-xs text-gray-400 sm:hidden">{invoice.supplierName}</p>
                      </div>
                    </td>
                    <td className="px-3 md:px-6 py-2 md:py-3 hidden sm:table-cell">
                      <p className="text-gray-800 text-xs md:text-sm truncate max-w-[120px] md:max-w-none">{invoice.supplierName}</p>
                    </td>
                    <td className="px-3 md:px-6 py-2 md:py-3">
                      <p className="font-semibold text-gray-800 text-xs md:text-sm">{formatCurrency(invoice.grandTotal)}</p>
                      {invoice.currency?.code && (
                        <p className="text-[10px] text-gray-400">
                          {invoice.currency.code}
                          {invoice.exchangeRate != null ? ` @ ${invoice.exchangeRate}` : ''}
                          {invoice.baseAmount != null
                            ? ` · Local ${Number(invoice.baseAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-3 md:px-6 py-2 md:py-3 hidden md:table-cell">
                      <p className={`text-xs md:text-sm font-semibold ${invoice.isOverdue ? 'text-red-600' : 'text-orange-600'}`}>
                        {formatCurrency(invoice.outstanding)}
                      </p>
                    </td>
                    <td className="px-3 md:px-6 py-2 md:py-3 hidden lg:table-cell">
                      <p className="text-xs md:text-sm text-gray-600">{formatDate(invoice.invoiceDate)}</p>
                    </td>
                    <td className="px-3 md:px-6 py-2 md:py-3">
                      <div className="flex flex-col gap-0.5">
                        <span className={`text-[8px] md:text-xs font-semibold px-1.5 md:px-2.5 py-0.5 md:py-1 rounded-full w-fit ${getStatusColor(invoice.invoiceStatus)}`}>
                          {invoice.invoiceStatus === 'Partially Paid' ? 'Partial' : invoice.invoiceStatus}
                        </span>
                        {invoice.isOverdue && (
                          <span className="text-[8px] md:text-[10px] font-bold text-red-600">OVERDUE</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 md:px-6 py-2 md:py-3">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openInvoice(invoice)}
                          className="p-1 md:p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                          title="View Detail"
                        >
                          <Eye className="w-3.5 h-3.5 md:w-4 md:h-4" />
                        </button>
                        <PortalActionsMenu
                          items={[
                            {
                              key: 'view',
                              label: 'View details',
                              icon: <Eye className="w-3.5 h-3.5" />,
                            },
                            {
                              key: 'edit',
                              label: 'Open draft',
                              icon: <Edit3 className="w-3.5 h-3.5" />,
                              show: Boolean(invoice.canEdit || invoice.invoiceStatus === 'Draft'),
                            },
                            {
                              key: 'createPayment',
                              label: 'Record payment',
                              icon: <Banknote className="w-3.5 h-3.5" />,
                              show:
                                Number(invoice.outstanding) > 0 &&
                                !['Draft', 'Cancelled', 'Paid'].includes(invoice.invoiceStatus),
                            },
                            {
                              key: 'print',
                              label: 'Print',
                              icon: <Printer className="w-3.5 h-3.5" />,
                            },
                            {
                              key: 'downloadPdf',
                              label: 'Report',
                              icon: <FileText className="w-3.5 h-3.5" />,
                            },
                            {
                              key: 'send',
                              label: 'Send email',
                              icon: <Send className="w-3.5 h-3.5" />,
                            },
                            {
                              key: 'cancel',
                              label: 'Cancel',
                              icon: <Ban className="w-3.5 h-3.5" />,
                              show: Boolean(invoice.canCancel),
                              danger: true,
                            },
                            {
                              key: 'delete',
                              label: 'Delete',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              show: Boolean(invoice.canDelete),
                              danger: true,
                            },
                          ]}
                          onSelect={(key) => handleInvoiceAction(key, invoice)}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Load More */}
        {pagination.hasNext && filteredInvoices.length > 0 && (
          <div className="flex justify-center py-3 md:py-4 border-t border-gray-100">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="px-4 md:px-6 py-1.5 md:py-2 text-xs md:text-sm font-semibold text-[#014582] hover:bg-[#014582]/10 rounded-lg transition-all disabled:opacity-50"
            >
              {loadingMore ? (
                <Loader2 className="w-4 h-4 animate-spin mx-auto" />
              ) : (
                'Load More'
              )}
            </button>
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="flex flex-col xs:flex-row items-center justify-between gap-3 bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
          <p className="text-[10px] md:text-sm text-gray-500 text-center xs:text-left">
            Showing {(pagination.page - 1) * pagination.limit + 1} –{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
          </p>
          <div className="flex gap-1 md:gap-2">
            <button
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={!pagination.hasPrev}
              className="p-1.5 md:p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </button>
            <span className="px-2 md:px-4 py-1 md:py-2 bg-[#014582]/10 text-[#014582] font-semibold rounded-lg text-xs md:text-sm">
              {pagination.page} / {pagination.pages}
            </span>
            <button
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={!pagination.hasNext}
              className="p-1.5 md:p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </button>
          </div>
        </div>
      )}

      {createPaymentInvoice && (
        <CreatePaymentFromInvoiceModal
          invoice={createPaymentInvoice}
          onClose={() => setCreatePaymentInvoice(null)}
          onCreated={() => fetchInvoices(true)}
          formatCurrency={formatCurrency}
        />
      )}

      {showCancelConfirm && (
        <ConfirmationModal
          title="Cancel Purchase Invoice"
          message="Are you sure you want to cancel this purchase invoice? This action cannot be undone."
          confirmLabel="Cancel Invoice"
          confirmColor="bg-red-500 hover:bg-red-600"
          onConfirm={handleCancelInvoice}
          onCancel={() => {
            setShowCancelConfirm(false);
            setInvoiceToActOn(null);
            setCancelReason('');
          }}
          loading={submitting}
          extraContent={
            <div className="mt-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Reason (Optional)</label>
              <input
                type="text"
                placeholder="Enter reason for cancellation"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
              />
            </div>
          }
        />
      )}

      {showDeleteConfirm && (
        <ConfirmationModal
          title="Delete Purchase Invoice"
          message="Are you sure you want to delete this purchase invoice? This action cannot be undone."
          confirmLabel="Delete"
          confirmColor="bg-red-500 hover:bg-red-600"
          onConfirm={handleDeleteInvoice}
          onCancel={() => {
            setShowDeleteConfirm(false);
            setInvoiceToActOn(null);
          }}
          loading={submitting}
        />
      )}
    </div>
  );
}

export function PurchaseInvoicesPage() {
  return (
    <Suspense fallback={null}>
      <PurchaseInvoicesPageInner />
    </Suspense>
  );
}

export default PurchaseInvoicesPage;
