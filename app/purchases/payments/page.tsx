'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft, Search, Plus, Eye, CreditCard, Users,
  ChevronDown, ChevronLeft, ChevronRight, Loader2,
  X, AlertCircle, CheckCircle, Clock,
  DollarSign, Calendar, Banknote, FileText,
  RefreshCw, Trash2, Building2, CalendarDays,
  Receipt, Wallet, ChevronRight as ChevronRightIcon,
  Check, Clock as ClockIcon, AlertTriangle,
  Ban, Filter, ArrowUpDown, CreditCard as CreditCardIcon,
  Send, Save, Printer, Download, Landmark,
  ReceiptText, ReceiptIndianRupee, ShoppingCart,
  User, Phone, Mail, Building, Edit3
} from 'lucide-react';
import { purchasePaymentService, PurchasePaymentModel, PurchasePaymentStats, Supplier, BankAccount, PurchaseInvoiceForPayment } from '../../api/purchasepayments/route';
import { bankAccountService } from '@/lib/bank-accounts-service';
import CreateBankAccountForm from '@/components/accounting/CreateBankAccountForm';
import {
  computeBaseAmount,
  fetchBaseCurrency,
  fetchCurrencies,
  formatMoney,
  lookupRate,
  type CurrencyMaster,
} from '../../../lib/multi-currency';
import toast from 'react-hot-toast';

// ─── TYPES ─────────────────────────────────────────────────────

interface CreateFormState {
  selectedSupplier: Supplier | null;
  supplierSearchResults: Supplier[];
  isSearchingSuppliers: boolean;
  availableInvoices: PurchaseInvoiceForPayment[];
  selectedInvoices: PurchaseInvoiceForPayment[];
  isLoadingInvoices: boolean;
  paymentMethod: string;
  selectedBankAccount: BankAccount | null;
  bankAccounts: BankAccount[];
  paymentDate: string;
  paymentAmount: string;
  paymentReference: string;
  paymentNotes: string;
  currencyId: string;
  exchangeRate: string;
  exchangeRateDate: string;
}

// ─── MAIN PAGE ──────────────────────────────────────────────────

function PurchasePaymentsPageInner() {
  const routedSearch = useSearchParams().get('search') || '';
  const [payments, setPayments] = useState<PurchasePaymentModel[]>([]);
  const [filteredPayments, setFilteredPayments] = useState<PurchasePaymentModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState(routedSearch);
  const [selectedFilter, setSelectedFilter] = useState('all');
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
  const [stats, setStats] = useState<PurchasePaymentStats>({
    todayCount: 0,
    todayAmount: 0,
    monthCount: 0,
    monthAmount: 0
  });
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [viewingPayment, setViewingPayment] = useState<PurchasePaymentModel | null>(null);
  const [detailStartEditing, setDetailStartEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [paymentToActOn, setPaymentToActOn] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // ─── Create Form State ──────────────────────────────────────
  const [formState, setFormState] = useState<CreateFormState>({
    selectedSupplier: null,
    supplierSearchResults: [],
    isSearchingSuppliers: false,
    availableInvoices: [],
    selectedInvoices: [],
    isLoadingInvoices: false,
    paymentMethod: 'Cash',
    selectedBankAccount: null,
    bankAccounts: [],
    paymentDate: new Date().toISOString().split('T')[0],
    paymentAmount: '',
    paymentReference: '',
    paymentNotes: '',
    currencyId: '',
    exchangeRate: '1',
    exchangeRateDate: new Date().toISOString().split('T')[0],
  });
  const [currencies, setCurrencies] = useState<CurrencyMaster[]>([]);
  const [baseCurrency, setBaseCurrency] = useState<CurrencyMaster | null>(null);

  const paymentMethods = ['Cash', 'Bank Transfer', 'Cheque', 'Credit Card', 'Online Payment', 'Other'];
  const filters = ['all', 'Completed', 'Pending', 'Failed', 'Cancelled'];
  const searchInputRef = useRef<HTMLInputElement>(null);

  // ─── Computed Values ─────────────────────────────────────────

  const selectedTotalAmount = formState.selectedInvoices.reduce((sum, inv) => sum + inv.amountToPay, 0);
  const totalOutstanding = formState.availableInvoices.reduce((sum, inv) => sum + inv.outstanding, 0);
  const basePaymentAmount = computeBaseAmount(
    parseFloat(formState.paymentAmount) || selectedTotalAmount,
    formState.exchangeRate
  );
  const selectedCurrency =
    currencies.find((c) => c.id === formState.currencyId) ||
    (formState.currencyId === baseCurrency?.id ? baseCurrency : null);
  const isForeignPayment =
    !!formState.currencyId &&
    !!baseCurrency?.id &&
    formState.currencyId !== baseCurrency.id;
  
  const canMakePayment = formState.selectedSupplier !== null && 
    formState.selectedInvoices.length > 0 && 
    selectedTotalAmount > 0;

  // ─── Fetch Payments ──────────────────────────────────────────

  const fetchPayments = useCallback(async (resetPage = true) => {
    setLoading(true);
    try {
      const page = resetPage ? 1 : pagination.page;
      const response = await purchasePaymentService.getPayments({
        page,
        limit: pagination.limit,
        search: searchTerm || undefined,
        status: selectedFilter !== 'all' ? selectedFilter : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      setPayments(response.data || []);
      setFilteredPayments(response.data || []);
      setPagination(response.pagination);
      if (response.stats) {
        setStats(response.stats);
      }
    } catch (error: any) {
      console.error('Failed to fetch payments:', error);
      alert(error.message || 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, selectedFilter, fromDate, toDate, pagination.page, pagination.limit]);

  // ─── Load More ──────────────────────────────────────────────

  const loadMore = useCallback(async () => {
    if (!pagination.hasNext || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = pagination.page + 1;
      const response = await purchasePaymentService.getPayments({
        page: nextPage,
        limit: pagination.limit,
        search: searchTerm || undefined,
        status: selectedFilter !== 'all' ? selectedFilter : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      setPayments(prev => [...prev, ...(response.data || [])]);
      setFilteredPayments(prev => [...prev, ...(response.data || [])]);
      setPagination(response.pagination);
    } catch (error) {
      console.error('Failed to load more payments:', error);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination.hasNext, pagination.page, pagination.limit, searchTerm, selectedFilter, fromDate, toDate]);

  // ─── Apply Local Filters ────────────────────────────────────

  useEffect(() => {
    const filtered = payments.filter(item => {
      if (selectedFilter !== 'all' && item.status !== selectedFilter) {
        return false;
      }
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matches = item.paymentNumber.toLowerCase().includes(query) ||
          item.supplierName.toLowerCase().includes(query) ||
          (item.reference && item.reference.toLowerCase().includes(query));
        if (!matches) return false;
      }
      return true;
    });
    setFilteredPayments(filtered);
  }, [payments, selectedFilter, searchTerm]);

  // ─── Initial Fetch ──────────────────────────────────────────

  useEffect(() => {
    fetchPayments(true);
    (async () => {
      try {
        const [list, base] = await Promise.all([
          fetchCurrencies(true),
          fetchBaseCurrency(),
        ]);
        setCurrencies(list);
        setBaseCurrency(base);
        setFormState((prev) => ({
          ...prev,
          currencyId: prev.currencyId || base?.id || '',
        }));
      } catch (e) {
        console.error('Failed to load currencies:', e);
      }
    })();
  }, []);

  // ─── Search ──────────────────────────────────────────────────

  const handleSearch = (query: string) => {
    setSearchTerm(query);
    fetchPayments(true);
  };

  const clearSearch = () => {
    setSearchTerm('');
    fetchPayments(true);
  };

  // ─── Filter Change ──────────────────────────────────────────

  const handleFilterChange = (filter: string) => {
    setSelectedFilter(filter);
    fetchPayments(true);
  };

  const handleDateFilter = () => {
    fetchPayments(true);
  };

  const handleRefresh = () => {
    fetchPayments(true);
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, page }));
    fetchPayments(false);
  };

  // ─── Create Form Functions ───────────────────────────────────

  const openCreateForm = () => {
    resetForm();
    fetchBankAccounts();
    setShowCreateForm(true);
  };

  const closeCreateForm = () => {
    setShowCreateForm(false);
    resetForm();
  };

  const resetForm = () => {
    setFormState((prev) => ({
      selectedSupplier: null,
      supplierSearchResults: [],
      isSearchingSuppliers: false,
      availableInvoices: [],
      selectedInvoices: [],
      isLoadingInvoices: false,
      paymentMethod: 'Cash',
      selectedBankAccount: null,
      bankAccounts: prev.bankAccounts,
      paymentDate: new Date().toISOString().split('T')[0],
      paymentAmount: '',
      paymentReference: '',
      paymentNotes: '',
      currencyId: baseCurrency?.id || '',
      exchangeRate: '1',
      exchangeRateDate: new Date().toISOString().split('T')[0],
    }));
  };

  const searchSuppliers = async (query: string) => {
    if (query.trim().length < 2) {
      setFormState((prev: CreateFormState) => ({ ...prev, supplierSearchResults: [] }));
      return;
    }
    setFormState((prev: CreateFormState) => ({ ...prev, isSearchingSuppliers: true }));
    try {
      const results = await purchasePaymentService.searchSuppliers(query);
      setFormState((prev: CreateFormState) => ({ ...prev, supplierSearchResults: results }));
    } catch (error) {
      console.error('Failed to search suppliers:', error);
      setFormState((prev: CreateFormState) => ({ ...prev, supplierSearchResults: [] }));
    } finally {
      setFormState((prev: CreateFormState) => ({ ...prev, isSearchingSuppliers: false }));
    }
  };

  const selectSupplier = async (supplier: Supplier) => {
    setFormState((prev: CreateFormState) => ({ ...prev, selectedSupplier: supplier, supplierSearchResults: [] }));
    
    // Fetch invoices for this supplier
    setFormState((prev: CreateFormState) => ({ ...prev, isLoadingInvoices: true }));
    try {
      const invoices = await purchasePaymentService.getSupplierInvoices(supplier.id);
      const primaryInvoice = invoices[0];
      const currencyId =
        primaryInvoice?.currencyId ||
        primaryInvoice?.currency?.id ||
        supplier.currencyId ||
        supplier.currency?.id ||
        baseCurrency?.id ||
        '';
      let rate = primaryInvoice?.exchangeRate != null ? String(primaryInvoice.exchangeRate) : '1';
      if (
        currencyId &&
        baseCurrency?.id &&
        currencyId !== baseCurrency.id &&
        primaryInvoice?.exchangeRate == null
      ) {
        const found = await lookupRate({
          fromCurrencyId: currencyId,
          toCurrencyId: baseCurrency.id,
          date: new Date().toISOString().split('T')[0],
        });
        if (found?.rate) rate = String(found.rate);
      } else if (currencyId && baseCurrency?.id && currencyId === baseCurrency.id) {
        rate = '1';
      }

      setFormState((prev: CreateFormState) => {
        const selected = invoices.map(inv => ({
          ...inv,
          isSelected: true,
          amountToPay: inv.outstanding
        }));
        const total = selected.reduce((sum, inv) => sum + inv.amountToPay, 0);
        return {
          ...prev,
          availableInvoices: invoices,
          selectedInvoices: selected,
          paymentAmount: total.toFixed(2),
          isLoadingInvoices: false,
          currencyId,
          exchangeRate: rate,
          exchangeRateDate: prev.paymentDate,
        };
      });
    } catch (error) {
      console.error('Failed to fetch invoices:', error);
      setFormState((prev: CreateFormState) => ({ ...prev, availableInvoices: [], selectedInvoices: [], isLoadingInvoices: false }));
    }
  };

  const toggleInvoiceSelection = (invoice: PurchaseInvoiceForPayment) => {
    setFormState((prev: CreateFormState) => {
      const existing = prev.selectedInvoices.find(inv => inv.id === invoice.id);
      let updated: PurchaseInvoiceForPayment[];
      if (existing) {
        updated = prev.selectedInvoices.filter(inv => inv.id !== invoice.id);
      } else {
        updated = [...prev.selectedInvoices, { ...invoice, isSelected: true, amountToPay: invoice.outstanding }];
      }
      const total = updated.reduce((sum, inv) => sum + inv.amountToPay, 0);
      return { ...prev, selectedInvoices: updated, paymentAmount: total.toFixed(2) };
    });
  };

  const updateInvoiceAmount = (invoiceId: string, amount: number) => {
    setFormState((prev: CreateFormState) => {
      const updated = prev.selectedInvoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const capped = Math.min(Math.max(0, amount), inv.outstanding);
        return { ...inv, amountToPay: capped };
      });
      const total = updated.reduce((sum, inv) => sum + inv.amountToPay, 0);
      return { ...prev, selectedInvoices: updated, paymentAmount: total.toFixed(2) };
    });
  };

  const fetchBankAccounts = useCallback(async () => {
    try {
      const response = await bankAccountService.getAccounts({ limit: 100, status: 'Active' });
      setFormState((prev: CreateFormState) => ({ ...prev, bankAccounts: response.data }));
    } catch (error) {
      console.error('Failed to fetch bank accounts:', error);
    }
  }, []);

  useEffect(() => {
    fetchBankAccounts();
  }, [fetchBankAccounts]);

  // ─── Submit Payment ─────────────────────────────────────────

  const handleMakePayment = async () => {
    if (!formState.selectedSupplier) {
      toast.error('Please select a supplier');
      return;
    }
    if (formState.selectedInvoices.length === 0) {
      toast.error('Please select at least one invoice');
      return;
    }
    for (const inv of formState.selectedInvoices) {
      if (inv.amountToPay <= 0) {
        toast.error(`Enter a valid amount for invoice ${inv.invoiceNumber}`);
        return;
      }
      if (inv.amountToPay > inv.outstanding) {
        toast.error(
          `Amount for ${inv.invoiceNumber} cannot exceed outstanding ${inv.outstanding}`
        );
        return;
      }
    }

    const amount = parseFloat(formState.paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('Enter a valid payment amount');
      return;
    }

    const invoiceTotal = formState.selectedInvoices.reduce((sum, inv) => sum + inv.amountToPay, 0);
    if (Math.abs(amount - invoiceTotal) > 0.01) {
      toast.error('Total payment amount must match the sum of selected invoice amounts');
      return;
    }
    
    const isBankTransfer = formState.paymentMethod === 'Bank Transfer' || 
                           formState.paymentMethod === 'Cheque' || 
                           formState.paymentMethod === 'Online Payment' ||
                           formState.paymentMethod === 'Credit Card';
    
    if (isBankTransfer && !formState.selectedBankAccount) {
      toast.error(`Please select a bank account for ${formState.paymentMethod}`);
      return;
    }

    // Client-side bank balance guard (Cash is enforced on the server via COA)
    if (isBankTransfer && formState.selectedBankAccount) {
      const bank = formState.selectedBankAccount as BankAccount & {
        currentBalance?: number;
      };
      const available = Number(bank.currentBalance ?? bank.balance) || 0;
      if (available < amount) {
        toast.error(
          `Insufficient bank balance. Available: ${available.toLocaleString()}, Required: ${amount.toLocaleString()}. Payment cannot proceed.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const invoicePayments = formState.selectedInvoices.map(inv => ({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        amountPaid: inv.amountToPay
      }));

      await purchasePaymentService.makePayment({
        supplierId: formState.selectedSupplier.id,
        supplierName: formState.selectedSupplier.name,
        amount: amount,
        paymentMethod: formState.paymentMethod,
        bankAccountId: formState.selectedBankAccount?.id,
        bankAccountName: formState.selectedBankAccount?.accountName || '',
        reference: formState.paymentReference,
        notes: formState.paymentNotes,
        currencyId: formState.currencyId || undefined,
        exchangeRate: Number(formState.exchangeRate) || 1,
        exchangeRateDate: formState.exchangeRateDate || formState.paymentDate,
        invoicePayments
      });

      toast.success('Payment made successfully');
      closeCreateForm();
      fetchPayments(true);
    } catch (error: any) {
      console.error('Failed to make payment:', error);
      toast.error(error.message || 'Failed to make payment');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Payment Actions ─────────────────────────────────────────

  const handleCancelPayment = async () => {
    if (!paymentToActOn) return;
    setSubmitting(true);
    try {
      await purchasePaymentService.cancelPayment(paymentToActOn, cancelReason || 'Cancelled by user');
      setShowCancelConfirm(false);
      setPaymentToActOn(null);
      setCancelReason('');
      fetchPayments(true);
    } catch (error: any) {
      console.error('Failed to cancel payment:', error);
      alert(error.message || 'Failed to cancel payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePayment = async () => {
    if (!paymentToActOn) return;
    setSubmitting(true);
    try {
      await purchasePaymentService.deletePayment(paymentToActOn);
      setShowDeleteConfirm(false);
      setPaymentToActOn(null);
      setViewingPayment(null);
      fetchPayments(true);
    } catch (error: any) {
      console.error('Failed to delete payment:', error);
      alert(error.message || 'Failed to delete payment');
    } finally {
      setSubmitting(false);
    }
  };

  const viewPaymentDetail = (payment: PurchasePaymentModel, startEditing = false) => {
    setDetailStartEditing(startEditing);
    setViewingPayment(payment);
  };

  // ─── Helper Functions ──────────────────────────────────────

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Completed': return 'bg-green-100 text-green-700';
      case 'Pending': return 'bg-yellow-100 text-yellow-700';
      case 'Failed': return 'bg-red-100 text-red-700';
      case 'Cancelled': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };


  const formatCurrency = (amount: number | undefined | null) => {
    if (amount == null) return 'Rs. 0.00';
    return `Rs. ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  // ─── RENDER ──────────────────────────────────────────────────

  return (
    <div className="space-y-4 md:space-y-6">
      {showCreateForm ? (
        <CreatePaymentForm
          formState={formState}
          setFormState={setFormState}
          searchSuppliers={searchSuppliers}
          selectSupplier={selectSupplier}
          toggleInvoiceSelection={toggleInvoiceSelection}
          updateInvoiceAmount={updateInvoiceAmount}
          handleMakePayment={handleMakePayment}
          closeCreateForm={closeCreateForm}
          submitting={submitting}
          canMakePayment={canMakePayment}
          selectedTotalAmount={selectedTotalAmount}
          totalOutstanding={totalOutstanding}
          basePaymentAmount={basePaymentAmount}
          selectedCurrency={selectedCurrency}
          baseCurrency={baseCurrency}
          currencies={currencies}
          isForeignPayment={isForeignPayment}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          paymentMethods={paymentMethods}
        />
      ) : (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link href="/warehouse/dashboard" className="p-2 hover:bg-gray-100 rounded-lg transition-all">
                <ArrowLeft className="w-5 h-5 text-gray-500" />
              </Link>
              <h2 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                <CreditCard className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
                Purchase Payments
                <span className="text-xs md:text-sm font-normal text-gray-400 ml-1 md:ml-2">
                  ({pagination.total} payments)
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
                onClick={openCreateForm}
                className="flex items-center gap-1 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all shadow-lg shadow-[#014582]/25"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Make Payment</span>
                <span className="sm:hidden">Pay</span>
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Today's Payments</p>
              <p className="text-lg md:text-xl font-bold text-gray-800 mt-0.5 md:mt-1">{stats.todayCount}</p>
              <p className="text-xs md:text-sm font-semibold text-green-600">{formatCurrency(stats.todayAmount)}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">This Month</p>
              <p className="text-lg md:text-xl font-bold text-gray-800 mt-0.5 md:mt-1">{stats.monthCount}</p>
              <p className="text-xs md:text-sm font-semibold text-blue-600">{formatCurrency(stats.monthAmount)}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Total Records</p>
              <p className="text-lg md:text-xl font-bold text-gray-800 mt-0.5 md:mt-1">{pagination.total}</p>
              <p className="text-xs md:text-sm font-semibold text-purple-600">{pagination.pages} pages</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Current Page</p>
              <p className="text-lg md:text-xl font-bold text-gray-800 mt-0.5 md:mt-1">{pagination.page}</p>
              <p className="text-xs md:text-sm font-semibold text-orange-600">
                {pagination.hasNext ? 'More available' : 'Last page'}
              </p>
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
                  placeholder="Search payments..."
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
                    value={selectedFilter}
                    onChange={(e) => handleFilterChange(e.target.value)}
                    className="appearance-none w-full px-3 md:px-4 py-1.5 md:py-2 pr-8 md:pr-10 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                  >
                    {filters.map((filter) => (
                      <option key={filter} value={filter}>
                        {filter.charAt(0).toUpperCase() + filter.slice(1)}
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
            {['all', 'Completed', 'Pending', 'Failed', 'Cancelled'].map((filter) => (
              <button
                key={filter}
                onClick={() => handleFilterChange(filter)}
                className={`px-2.5 md:px-3 py-1 md:py-1.5 rounded-full text-[10px] md:text-xs font-semibold transition-all ${
                  selectedFilter === filter
                    ? 'bg-[#014582] text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {filter.charAt(0).toUpperCase() + filter.slice(1)}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs md:text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Payment</th>
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider hidden sm:table-cell">Supplier</th>
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Amount</th>
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider hidden md:table-cell">Method</th>
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider hidden lg:table-cell">Date</th>
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="text-left px-3 md:px-6 py-2 md:py-3 text-[10px] md:text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && payments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 md:py-12">
                        <Loader2 className="w-6 h-6 md:w-8 md:h-8 mx-auto text-[#014582] animate-spin" />
                        <p className="mt-2 text-xs md:text-sm text-gray-500">Loading payments...</p>
                      </td>
                    </tr>
                  ) : filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 md:py-12 text-gray-400">
                        <CreditCard className="w-8 h-8 md:w-12 md:h-12 mx-auto mb-2 md:mb-3 text-gray-300" />
                        <p className="text-sm md:text-lg font-medium text-gray-500">No payments found</p>
                        <p className="text-xs md:text-sm text-gray-400">Try adjusting your search or filters</p>
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((payment) => (
                      <tr key={payment.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                        <td className="px-3 md:px-6 py-2 md:py-3">
                          <div>
                            <p className="font-medium text-[#014582] text-xs md:text-sm">{payment.paymentNumber}</p>
                            <p className="text-[10px] md:text-xs text-gray-400 sm:hidden">{payment.supplierName}</p>
                          </div>
                        </td>
                        <td className="px-3 md:px-6 py-2 md:py-3 hidden sm:table-cell">
                          <p className="text-gray-800 text-xs md:text-sm truncate max-w-[120px] md:max-w-none">{payment.supplierName}</p>
                        </td>
                        <td className="px-3 md:px-6 py-2 md:py-3">
                          <p className="font-semibold text-gray-800 text-xs md:text-sm">{formatCurrency(payment.amount)}</p>
                        </td>
                        <td className="px-3 md:px-6 py-2 md:py-3 hidden md:table-cell">
                          <span className="text-[10px] md:text-xs bg-purple-50 text-purple-700 font-semibold px-1.5 md:px-2.5 py-0.5 md:py-1 rounded-full">
                            {payment.paymentMethod}
                          </span>
                        </td>
                        <td className="px-3 md:px-6 py-2 md:py-3 hidden lg:table-cell">
                          <p className="text-xs md:text-sm text-gray-600">{formatDate(payment.paymentDate)}</p>
                        </td>
                        <td className="px-3 md:px-6 py-2 md:py-3">
                          <span className={`text-[8px] md:text-xs font-semibold px-1.5 md:px-2.5 py-0.5 md:py-1 rounded-full w-fit ${getStatusColor(payment.status)}`}>
                            {payment.status}
                          </span>
                        </td>
                        <td className="px-3 md:px-6 py-2 md:py-3">
                          <div className="flex items-center gap-1 md:gap-2">
                            <button
                              onClick={() => viewPaymentDetail(payment)}
                              className="p-1 md:p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                              title="View Detail"
                            >
                              <Eye className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            </button>
                            {(payment.canEdit || payment.status !== 'Cancelled') && (
                              <button
                                onClick={() => viewPaymentDetail(payment, true)}
                                className="p-1 md:p-1.5 text-gray-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-all"
                                title="Edit Payment"
                              >
                                <Edit3 className="w-3.5 h-3.5 md:w-4 md:h-4" />
                              </button>
                            )}
                            {payment.canCancel && (
                              <button
                                onClick={() => {
                                  setPaymentToActOn(payment.id);
                                  setShowCancelConfirm(true);
                                }}
                                className="p-1 md:p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-all"
                                title="Cancel"
                              >
                                <Ban className="w-3.5 h-3.5 md:w-4 md:h-4" />
                              </button>
                            )}
                            {payment.canDelete && (
                              <button
                                onClick={() => {
                                  setPaymentToActOn(payment.id);
                                  setShowDeleteConfirm(true);
                                }}
                                className="p-1 md:p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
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

            {/* Load More */}
            {pagination.hasNext && filteredPayments.length > 0 && (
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
        </>
      )}

      {/* Payment Detail Modal */}
      {viewingPayment && (
        <PaymentDetailModal
          payment={viewingPayment}
          initialEditing={detailStartEditing}
          onClose={() => {
            setViewingPayment(null);
            setDetailStartEditing(false);
          }}
          onSaveEdit={async (id: string, data: any) => {
            setSubmitting(true);
            try {
              const updated = await purchasePaymentService.updatePayment(id, data);
              setViewingPayment(updated);
              setDetailStartEditing(false);
              fetchPayments(true);
            } catch (error: any) {
              alert(error.message || 'Failed to update payment');
            } finally {
              setSubmitting(false);
            }
          }}
          onCancel={(id: string) => {
            setViewingPayment(null);
            setDetailStartEditing(false);
            setPaymentToActOn(id);
            setShowCancelConfirm(true);
          }}
          onDelete={(id: string) => {
            setViewingPayment(null);
            setDetailStartEditing(false);
            setPaymentToActOn(id);
            setShowDeleteConfirm(true);
          }}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          getStatusColor={getStatusColor}
          submitting={submitting}
        />
      )}

      {/* Cancel Confirmation Modal */}
      {showCancelConfirm && (
        <ConfirmationModal
          title="Cancel Payment"
          message="Are you sure you want to cancel this payment? This action cannot be undone."
          confirmLabel="Cancel Payment"
          confirmColor="bg-orange-500 hover:bg-orange-600"
          onConfirm={handleCancelPayment}
          onCancel={() => {
            setShowCancelConfirm(false);
            setPaymentToActOn(null);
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

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <ConfirmationModal
          title="Delete Payment"
          message="Are you sure you want to delete this payment? This action cannot be undone."
          confirmLabel="Delete"
          confirmColor="bg-red-500 hover:bg-red-600"
          onConfirm={handleDeletePayment}
          onCancel={() => {
            setShowDeleteConfirm(false);
            setPaymentToActOn(null);
          }}
          loading={submitting}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CREATE PAYMENT FORM
// ═══════════════════════════════════════════════════════════════

function CreatePaymentForm({
  formState,
  setFormState,
  searchSuppliers,
  selectSupplier,
  toggleInvoiceSelection,
  updateInvoiceAmount,
  handleMakePayment,
  closeCreateForm,
  submitting,
  canMakePayment,
  selectedTotalAmount,
  totalOutstanding,
  basePaymentAmount,
  selectedCurrency,
  baseCurrency,
  currencies = [],
  isForeignPayment,
  formatCurrency,
  formatDate,
  paymentMethods
}: any) {
  const [supplierSearchQuery, setSupplierSearchQuery] = useState('');
  const [showAddBankModal, setShowAddBankModal] = useState(false);
  const [creatingBank, setCreatingBank] = useState(false);

  const handleSearchSuppliers = (query: string) => {
    setSupplierSearchQuery(query);
    searchSuppliers(query);
  };

  const isBankTransfer = formState.paymentMethod === 'Bank Transfer' || 
                         formState.paymentMethod === 'Cheque' || 
                         formState.paymentMethod === 'Online Payment';

  const handleCreateBankAccount = async (data: Record<string, unknown>) => {
    setCreatingBank(true);
    try {
      const created = await bankAccountService.createAccount(data as any);
      const response = await bankAccountService.getAccounts({ limit: 100, status: 'Active' });
      const accounts = response.data;
      const selectedBankAccount =
        accounts.find((acc) => acc.id === created.id) ||
        ({
          id: created.id,
          accountName: created.accountName,
          bankName: created.bankName,
          accountNumber: created.accountNumber,
          accountType: created.accountType,
          balance: created.currentBalance,
          currency: created.currency,
          isActive: created.status === 'Active',
        } as BankAccount);

      setFormState((prev: CreateFormState) => ({
        ...prev,
        bankAccounts: accounts,
        selectedBankAccount,
      }));
      setShowAddBankModal(false);
    } catch (error: any) {
      alert(error.message || 'Failed to create bank account');
    } finally {
      setCreatingBank(false);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={closeCreateForm} className="p-2 hover:bg-gray-100 rounded-lg transition-all">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </button>
          <h2 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
            <CreditCard className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
            Make Payment
          </h2>
        </div>
        <button onClick={closeCreateForm} className="p-2 hover:bg-gray-100 rounded-lg transition-all">
          <X className="w-5 h-5 text-gray-500" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Left Column - Supplier & Invoices */}
        <div className="lg:col-span-2 space-y-4">
          {/* Supplier Selection */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-5">
            <h3 className="text-sm md:text-base font-bold text-gray-700 mb-3">Select Supplier</h3>
            <div className="relative">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search supplier by name, email, phone..."
                  value={supplierSearchQuery}
                  onChange={(e) => handleSearchSuppliers(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
                />
              </div>

              {formState.isSearchingSuppliers && (
                <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 p-4">
                  <Loader2 className="w-6 h-6 mx-auto text-[#014582] animate-spin" />
                </div>
              )}

              {formState.supplierSearchResults.length > 0 && !formState.isSearchingSuppliers && (
                <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-60 overflow-y-auto">
                  {formState.supplierSearchResults.map((supplier: Supplier) => (
                    <button
                      key={supplier.id}
                      onClick={() => selectSupplier(supplier)}
                      className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-none transition-colors"
                    >
                      <p className="font-medium text-gray-800 text-sm">{supplier.name}</p>
                      <p className="text-xs text-gray-400">
                        {supplier.email} {supplier.phone && `• ${supplier.phone}`}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {formState.selectedSupplier && (
              <div className="mt-3 p-3 bg-[#014582]/5 border border-[#014582]/20 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-800 text-sm">{formState.selectedSupplier.name}</p>
                    <p className="text-xs text-gray-500">
                      {formState.selectedSupplier.email} {formState.selectedSupplier.phone && `• ${formState.selectedSupplier.phone}`}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setFormState((prev: CreateFormState) => ({ 
                        ...prev, 
                        selectedSupplier: null, 
                        supplierSearchResults: [],
                        supplierSearchQuery: '',
                        availableInvoices: [],
                        selectedInvoices: [],
                        paymentAmount: ''
                      }));
                      setSupplierSearchQuery('');
                    }}
                    className="p-1 hover:bg-gray-200 rounded-lg transition-all"
                  >
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Invoice Selection */}
          {formState.selectedSupplier && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm md:text-base font-bold text-gray-700">Select Invoices</h3>
                <span className="text-xs md:text-sm text-gray-400">
                  {formState.selectedInvoices.length} selected
                </span>
              </div>

              {formState.isLoadingInvoices ? (
                <div className="text-center py-8">
                  <Loader2 className="w-8 h-8 mx-auto text-[#014582] animate-spin" />
                  <p className="mt-2 text-xs md:text-sm text-gray-400">Loading invoices...</p>
                </div>
              ) : formState.availableInvoices.length === 0 ? (
                <div className="text-center py-8 text-gray-400">
                  <Receipt className="w-8 h-8 md:w-10 md:h-10 mx-auto mb-2 text-gray-300" />
                  <p className="text-sm md:text-base">No unpaid invoices found</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 md:max-h-80 overflow-y-auto">
                  {formState.availableInvoices.map((invoice: PurchaseInvoiceForPayment) => {
                    const selectedInv = formState.selectedInvoices.find((inv) => inv.id === invoice.id);
                    const isSelected = Boolean(selectedInv);
                    const amountToPay = selectedInv?.amountToPay ?? 0;
                    const isOverdue = new Date(invoice.dueDate) < new Date();
                    return (
                      <div
                        key={invoice.id}
                        className={`p-3 border rounded-lg transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#014582] bg-[#014582]/5'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                        onClick={() => toggleInvoiceSelection(invoice)}
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-1" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleInvoiceSelection(invoice)}
                              className="w-4 h-4 text-[#014582] rounded border-gray-300 focus:ring-[#014582] cursor-pointer"
                            />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-start justify-between">
                              <div>
                                <p className="font-medium text-[#014582] text-sm">{invoice.invoiceNumber}</p>
                                {invoice.supplierInvoiceNo && (
                                  <p className="text-[10px] md:text-xs text-gray-400">
                                    Supplier Inv: {invoice.supplierInvoiceNo}
                                  </p>
                                )}
                                <p className="text-[10px] md:text-xs text-gray-400">
                                  Due: {formatDate(invoice.dueDate)}
                                  {isOverdue && (
                                    <span className="ml-1 md:ml-2 text-red-500 font-semibold">OVERDUE</span>
                                  )}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-bold text-gray-800 text-sm">{formatCurrency(invoice.outstanding)}</p>
                                {isOverdue && (
                                  <span className="text-[10px] md:text-xs text-red-500 font-semibold">OVERDUE</span>
                                )}
                              </div>
                            </div>
                            {isSelected && (
                              <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                <div className="flex-1">
                                  <label className="text-[10px] md:text-xs text-gray-500">Amount to Pay</label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max={invoice.outstanding}
                                    value={amountToPay}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      if (raw === '') {
                                        updateInvoiceAmount(invoice.id, 0);
                                        return;
                                      }
                                      const parsed = parseFloat(raw);
                                      if (!Number.isNaN(parsed)) {
                                        updateInvoiceAmount(invoice.id, parsed);
                                      }
                                    }}
                                    className="w-full px-2 md:px-3 py-1 md:py-1.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
                                  />
                                  <p className="text-[10px] text-gray-400 mt-0.5">
                                    Max: {formatCurrency(invoice.outstanding)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => updateInvoiceAmount(invoice.id, invoice.outstanding)}
                                  className="self-end px-2 md:px-3 py-1 md:py-1.5 text-[10px] md:text-xs font-semibold text-[#014582] hover:bg-[#014582]/10 rounded-lg transition-all"
                                >
                                  Full
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column - Payment Details */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-5">
            <h3 className="text-sm md:text-base font-bold text-gray-700 mb-3">Payment Details</h3>

            <div className="space-y-3">
              {/* Payment Date */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Payment Date *</label>
                <input
                  type="date"
                  value={formState.paymentDate}
                  onChange={(e) => setFormState((prev: CreateFormState) => ({ ...prev, paymentDate: e.target.value }))}
                  className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
                />
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Payment Method *</label>
                <select
                  value={formState.paymentMethod}
                  onChange={(e) => setFormState((prev: CreateFormState) => ({ ...prev, paymentMethod: e.target.value }))}
                  className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                >
                  {paymentMethods.map((method: string) => (
                    <option key={method} value={method}>{method}</option>
                  ))}
                </select>
              </div>

              {/* Bank Account */}
              {isBankTransfer && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs md:text-sm font-semibold text-gray-700">Bank Account *</label>
                    <button
                      type="button"
                      onClick={() => setShowAddBankModal(true)}
                      className="text-[10px] md:text-xs font-semibold text-[#014582] hover:underline"
                    >
                      + Add Bank Account
                    </button>
                  </div>
                  <select
                    value={formState.selectedBankAccount?.id || ''}
                    onChange={(e) => {
                      const account = formState.bankAccounts.find((acc: any) => acc.id === e.target.value);
                      setFormState((prev: CreateFormState) => ({ ...prev, selectedBankAccount: account || null }));
                    }}
                    className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                  >
                    <option value="">Select Bank Account</option>
                    {formState.bankAccounts.map((account: any) => (
                      <option key={account.id} value={account.id}>
                        {account.accountName} - {account.bankName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Currency */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Currency</label>
                <select
                  value={formState.currencyId || ''}
                  onChange={(e) => {
                    const currencyId = e.target.value;
                    setFormState((prev: CreateFormState) => ({
                      ...prev,
                      currencyId,
                      exchangeRate:
                        baseCurrency?.id && currencyId === baseCurrency.id ? '1' : prev.exchangeRate,
                      exchangeRateDate: prev.paymentDate,
                    }));
                  }}
                  className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                >
                  <option value="">Select...</option>
                  {currencies.map((c: CurrencyMaster) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Exchange Rate */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Exchange Rate</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.exchangeRate}
                  onChange={(e) =>
                    setFormState((prev: CreateFormState) => ({
                      ...prev,
                      exchangeRate: e.target.value,
                      exchangeRateDate: prev.paymentDate,
                    }))
                  }
                  className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
                />
                <p className="text-[10px] text-gray-400 mt-1">
                  1 {selectedCurrency?.code || 'foreign'} = rate × {baseCurrency?.code || 'base'}
                </p>
              </div>

              {/* Amount */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">
                  Payment Amount ({selectedCurrency?.code || 'Foreign'}) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-xs md:text-sm">
                    {selectedCurrency?.symbol || 'Rs.'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formState.paymentAmount}
                    onChange={(e) => setFormState((prev: CreateFormState) => ({ ...prev, paymentAmount: e.target.value }))}
                    className="w-full pl-9 md:pl-10 pr-3 md:pr-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
                    placeholder="0.00"
                  />
                </div>
                <p className="text-[10px] md:text-xs text-gray-500 mt-1.5">
                  Base amount: {formatMoney(basePaymentAmount, baseCurrency)}
                </p>
                {isForeignPayment && (
                  <p className="text-[10px] md:text-xs text-amber-700 mt-1 bg-amber-50 border border-amber-100 rounded-md px-2 py-1.5">
                    FX gain/loss may be posted if this rate differs from the invoice rate when the payment is applied.
                  </p>
                )}
              </div>

              {/* Reference */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Reference (Optional)</label>
                <input
                  type="text"
                  placeholder="Enter reference"
                  value={formState.paymentReference}
                  onChange={(e) => setFormState((prev: CreateFormState) => ({ ...prev, paymentReference: e.target.value }))}
                  className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Notes (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Enter notes"
                  value={formState.paymentNotes}
                  onChange={(e) => setFormState((prev: CreateFormState) => ({ ...prev, paymentNotes: e.target.value }))}
                  className="w-full px-3 md:px-4 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none resize-none"
                />
              </div>
            </div>
          </div>

          {/* Summary */}
          {formState.selectedInvoices.length > 0 && (
            <div className="bg-[#014582]/5 border border-[#014582]/20 rounded-xl p-3 md:p-4">
              <div className="space-y-1 md:space-y-2 text-xs md:text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Supplier</span>
                  <span className="font-medium text-gray-800">{formState.selectedSupplier?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Invoices</span>
                  <span className="font-medium text-gray-800">{formState.selectedInvoices.length} invoices</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Payment Method</span>
                  <span className="font-medium text-gray-800">{formState.paymentMethod}</span>
                </div>
                <hr className="border-gray-200" />
                <div className="flex justify-between text-sm md:text-base">
                  <span className="font-bold text-gray-800">Total Amount</span>
                  <span className="font-bold text-[#014582]">{formatCurrency(selectedTotalAmount)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 md:gap-3">
            <button
              onClick={closeCreateForm}
              className="flex-1 px-3 md:px-4 py-2 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm font-medium text-gray-600 hover:bg-gray-50 transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handleMakePayment}
              disabled={!canMakePayment || submitting}
              className="flex-1 px-3 md:px-4 py-2 md:py-2.5 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all shadow-lg shadow-[#014582]/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 md:gap-2"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 md:w-4 md:h-4 animate-spin" />
              ) : (
                <CreditCard className="w-3.5 h-3.5 md:w-4 md:h-4" />
              )}
              Make Payment
            </button>
          </div>
        </div>
      </div>

      {showAddBankModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl">
            <CreateBankAccountForm
              onCancel={() => setShowAddBankModal(false)}
              onSave={handleCreateBankAccount}
              submitting={creatingBank}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// PAYMENT DETAIL MODAL
// ═══════════════════════════════════════════════════════════════

function PaymentDetailModal({
  payment,
  initialEditing = false,
  onClose,
  onSaveEdit,
  onCancel,
  onDelete,
  formatCurrency,
  formatDate,
  getStatusColor,
  submitting
}: any) {
  const canEdit = payment.canEdit || payment.status !== 'Cancelled';
  const [editing, setEditing] = useState(Boolean(initialEditing) && canEdit);
  const [form, setForm] = useState({
    paymentDate: payment.paymentDate?.slice?.(0, 10) || '',
    paymentMethod: payment.paymentMethod || 'Bank Transfer',
    reference: payment.reference || '',
    notes: payment.notes || '',
  });

  useEffect(() => {
    setEditing(Boolean(initialEditing) && (payment.canEdit || payment.status !== 'Cancelled'));
    setForm({
      paymentDate: payment.paymentDate?.slice?.(0, 10) || '',
      paymentMethod: payment.paymentMethod || 'Bank Transfer',
      reference: payment.reference || '',
      notes: payment.notes || '',
    });
  }, [payment.id, payment.paymentDate, payment.paymentMethod, payment.reference, payment.notes, payment.status, payment.canEdit, initialEditing]);

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between px-4 md:px-6 py-4 md:py-5 border-b border-gray-100 bg-gradient-to-r from-[#014582]/5 to-transparent">
          <div className="flex items-start gap-3 md:gap-4">
            <div className="w-10 h-10 md:w-12 md:h-12 bg-[#014582]/10 rounded-xl flex items-center justify-center flex-shrink-0">
              <CreditCard className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-gray-900">{payment.paymentNumber}</h2>
              <div className="flex flex-wrap items-center gap-1 md:gap-2 mt-1">
                <span className={`text-[10px] md:text-xs font-semibold px-2 md:px-2.5 py-0.5 md:py-1 rounded-full ${getStatusColor(payment.status)}`}>
                  {payment.status}
                </span>
                <span className="text-[10px] md:text-xs text-gray-400">•</span>
                <span className="text-[10px] md:text-xs text-gray-500">{formatDate(payment.paymentDate)}</span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 md:p-2 hover:bg-gray-100 rounded-lg transition-all flex-shrink-0">
            <X className="w-4 h-4 md:w-5 md:h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-4 md:p-6 overflow-y-auto max-h-[calc(90vh-160px)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 mb-4 md:mb-6">
            <div>
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Supplier</p>
              <p className="text-sm md:text-base font-semibold text-gray-800 mt-1">{payment.supplierName}</p>
            </div>
            <div>
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Amount</p>
              <p className="text-lg md:text-xl font-bold text-[#014582] mt-1">{formatCurrency(payment.amount)}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Amount / invoice allocation cannot be edited here</p>
            </div>
            <div>
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Payment Method</p>
              {editing ? (
                <select
                  className="mt-1 w-full rounded-lg border px-3 py-1.5 text-sm"
                  value={form.paymentMethod}
                  onChange={(e) => setForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                >
                  {['Cash', 'Bank Transfer', 'Cheque', 'Card', 'Other'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <p className="text-sm md:text-base font-semibold text-gray-800 mt-1">{payment.paymentMethod}</p>
              )}
            </div>
            <div>
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Date</p>
              {editing ? (
                <input
                  type="date"
                  className="mt-1 w-full rounded-lg border px-3 py-1.5 text-sm"
                  value={form.paymentDate}
                  onChange={(e) => setForm((p) => ({ ...p, paymentDate: e.target.value }))}
                />
              ) : (
                <p className="text-sm md:text-base font-semibold text-gray-800 mt-1">{formatDate(payment.paymentDate)}</p>
              )}
            </div>
          </div>

          {(payment.bankAccountName || editing) && (
            <div className="mb-3 md:mb-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Bank Account</p>
              <p className="text-sm md:text-base font-semibold text-gray-800 mt-1">{payment.bankAccountName || '—'}</p>
            </div>
          )}

          <div className="mb-3 md:mb-4">
            <p className="text-[10px] md:text-xs text-gray-400 font-medium">Reference</p>
            {editing ? (
              <input
                className="mt-1 w-full rounded-lg border px-3 py-1.5 text-sm"
                value={form.reference}
                onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))}
              />
            ) : (
              <p className="text-sm md:text-base font-semibold text-gray-800 mt-1">{payment.reference || '—'}</p>
            )}
          </div>

          <div className="mb-3 md:mb-4">
            <p className="text-[10px] md:text-xs text-gray-400 font-medium">Notes</p>
            {editing ? (
              <textarea
                className="mt-1 w-full rounded-lg border px-3 py-1.5 text-sm"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              />
            ) : (
              <p className="text-sm md:text-base text-gray-600 mt-1">{payment.notes || '—'}</p>
            )}
          </div>

          <div className="border-t border-gray-100 pt-3 md:pt-4 mt-3 md:mt-4">
            <div className="flex items-center justify-between mb-2 md:mb-3">
              <h4 className="text-sm md:text-base font-bold text-gray-700">Invoices Paid</h4>
              <span className="text-[10px] md:text-xs text-gray-400">{payment.totalInvoices} invoices</span>
            </div>
            <div className="space-y-2 max-h-48 md:max-h-64 overflow-y-auto">
              {payment.invoicePayments?.map((inv: any) => (
                <div key={inv.id} className="flex items-center justify-between py-1.5 md:py-2 border-b border-gray-50">
                  <div>
                    <p className="text-xs md:text-sm font-medium text-[#014582]">{inv.invoiceNumber}</p>
                    {inv.invoice && (
                      <p className="text-[10px] md:text-xs text-gray-400">Total: {formatCurrency(inv.invoice.grandTotal)}</p>
                    )}
                  </div>
                  <p className="text-xs md:text-sm font-semibold text-green-600">{formatCurrency(inv.amountPaid)}</p>
                </div>
              ))}
            </div>
          </div>

          {payment.journalEntry && (
            <div className="border-t border-gray-100 pt-3 md:pt-4 mt-3 md:mt-4">
              <div className="flex items-center gap-1.5 md:gap-2 mb-1.5 md:mb-2">
                <FileText className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400" />
                <h4 className="text-sm md:text-base font-bold text-gray-700">Journal Entry: {payment.journalEntry.entryNumber}</h4>
              </div>
              <div className="bg-gray-50 rounded-lg p-2 md:p-3 space-y-1">
                {payment.journalEntry.lines?.map((line: any) => (
                  <div key={line.id} className="flex items-center justify-between text-xs md:text-sm">
                    <span className="text-gray-600">{line.accountName}</span>
                    {line.debit > 0 && (
                      <span className="text-green-600 font-semibold">Dr {formatCurrency(line.debit)}</span>
                    )}
                    {line.credit > 0 && (
                      <span className="text-red-600 font-semibold">Cr {formatCurrency(line.credit)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 px-4 md:px-6 py-3 md:py-4 border-t border-gray-100 bg-gray-50">
          {canEdit && !editing && (
            <button
              onClick={() => setEditing(true)}
              className="flex-1 min-w-[100px] px-3 py-2 bg-slate-700 text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-slate-800 transition-all flex items-center justify-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
          {canEdit && editing && (
            <button
              onClick={async () => {
                await onSaveEdit(payment.id, form);
                setEditing(false);
              }}
              disabled={submitting}
              className="flex-1 min-w-[100px] px-3 py-2 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save
            </button>
          )}
          {payment.canCancel && !editing && (
            <button
              onClick={() => onCancel(payment.id)}
              disabled={submitting}
              className="flex-1 min-w-[100px] px-3 md:px-4 py-2 md:py-2.5 bg-orange-500 text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-orange-600 transition-all disabled:opacity-50"
            >
              Cancel Payment
            </button>
          )}
          {payment.canDelete && !editing && (
            <button
              onClick={() => onDelete(payment.id)}
              disabled={submitting}
              className="flex-1 min-w-[100px] px-3 md:px-4 py-2 md:py-2.5 border border-red-500 text-red-500 rounded-lg text-xs md:text-sm font-semibold hover:bg-red-50 transition-all disabled:opacity-50"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CONFIRMATION MODAL
// ═══════════════════════════════════════════════════════════════

function ConfirmationModal({
  title,
  message,
  confirmLabel,
  confirmColor,
  onConfirm,
  onCancel,
  loading,
  extraContent
}: {
  title: string;
  message: string;
  confirmLabel: string;
  confirmColor: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
  extraContent?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl mx-3 md:mx-0">
        <div className="p-4 md:p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-red-50 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
            <h3 className="text-base md:text-lg font-bold text-gray-900">{title}</h3>
          </div>
          <p className="text-sm md:text-base text-gray-600">{message}</p>
          {extraContent}
          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 mt-4 md:mt-6">
            <button
              onClick={onCancel}
              className="flex-1 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50 transition-all"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`flex-1 px-4 py-2.5 text-white rounded-lg text-sm font-semibold transition-all disabled:opacity-50 ${confirmColor}`}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
export function PurchasePaymentsPage() {
  return (
    <Suspense fallback={null}>
      <PurchasePaymentsPageInner />
    </Suspense>
  );
}

export default PurchasePaymentsPage;
