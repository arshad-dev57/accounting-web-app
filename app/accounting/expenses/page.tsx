'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCurrency } from '../../../lib/currency-context';
import Link from 'next/link';
import {
  ArrowLeft, Search, Plus, Eye, TrendingDown, Users,
  ChevronDown, ChevronLeft, ChevronRight, Loader2,
  X, AlertCircle, CheckCircle, Clock,
  DollarSign, Calendar, FileText,
  RefreshCw, Trash2, Building2, CalendarDays,
  Receipt, Wallet, ChevronRight as ChevronRightIcon,
  Check, Clock as ClockIcon, AlertTriangle,
  Ban, Filter, ArrowUpDown, CreditCard as CreditCardIcon,
  Send, Save, Printer, Download, Landmark,
  ReceiptText, ReceiptIndianRupee, ShoppingCart,
  User, Phone, Mail, Building, TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Edit, Archive, MoreVertical, Info, Layers,
  BookOpen, FileSpreadsheet, FileText as FileTextIcon,
  PlusCircle, MinusCircle, List, Scale,
  Filter as FilterIcon, Calendar as CalendarIcon,
  Download as DownloadIcon, Printer as PrinterIcon,
  Eye as EyeIcon, EyeOff, ChevronUp, ChevronDown as ChevronDownIcon,
  History, Building as BuildingIcon, Hash,
  Banknote as BanknoteIcon, CreditCard, Handshake, Home, ShoppingBag,
  Receipt as ReceiptIcon, Briefcase, DollarSign as DollarSignIcon,
  Home as HomeIcon, Bolt, Users as UsersIcon, Megaphone, Package, Plane, Utensils,
  Shield as Security, Wrench as Build, Monitor as Computer, Receipt as ReceiptIcon2,
  Paperclip, Upload, ExternalLink
} from 'lucide-react';
import {
  expenseService,
  Expense,
  ExpenseStats,
  ExpenseAccount,
  ExpenseAttachment,
  ExpenseDimension,
  Vendor,
  BankAccount,
} from '@/lib/expense-service';
import TaxRateSelect from '../../../components/TaxRateSelect';
import { loadPdfBranding, type PdfBranding } from '@/lib/pdf-branding';
import {
  MoneyVoucherReport,
  downloadMoneyVoucherPdf,
  printMoneyVoucher,
  type MoneyVoucherData,
} from '@/components/accounting/MoneyVoucherReport';

// ─── TYPES ─────────────────────────────────────────────────────

interface FilterState {
  status: string;
  expenseType: string;
  startDate: string;
  endDate: string;
}

interface ExpenseItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

// ─── MAIN PAGE ──────────────────────────────────────────────────

function ExpensesPageInner() {
  const routedSearch = useSearchParams().get('search') || '';
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState(routedSearch);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    pages: 0,
    hasNext: false,
    hasPrev: false
  });
  const [stats, setStats] = useState<ExpenseStats>({
    totalExpense: 0,
    totalTax: 0,
    totalCount: 0,
    thisMonth: 0,
    thisWeek: 0,
    byType: {}
  });
  const [filter, setFilter] = useState<FilterState>({
    status: 'All',
    expenseType: 'All',
    startDate: '',
    endDate: ''
  });
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseAccounts, setExpenseAccounts] = useState<ExpenseAccount[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [departments, setDepartments] = useState<ExpenseDimension[]>([]);
  const [costCenters, setCostCenters] = useState<ExpenseDimension[]>([]);

  const { symbol: currencySymbol } = useCurrency();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const statusOptions = ['All', 'Draft', 'Posted', 'Cancelled'];
  const expenseTypeOptions = ['All', 'Rent', 'Utilities', 'Salaries', 'Marketing', 'Office Supplies', 'Travel', 'Meals', 'Insurance', 'Maintenance', 'Software', 'Taxes', 'Miscellaneous', 'Other'];
  const paymentMethods = ['Cash', 'Bank Transfer', 'Cheque', 'Credit Card'];

  // ─── Get Currency Symbol from Local Storage ──────────────────

  // ─── Fetch Dropdown Data ─────────────────────────────────────

  const fetchDropdownData = useCallback(async () => {
    try {
      const [accountsRes, vendorsRes, bankRes, dimensionsRes] = await Promise.all([
        expenseService.getExpenseAccounts(),
        expenseService.getVendors(),
        expenseService.getBankAccounts(),
        expenseService.getDimensions(),
      ]);
      setExpenseAccounts(accountsRes || []);
      setVendors(vendorsRes || []);
      setBankAccounts(bankRes || []);
      setDepartments(dimensionsRes?.departments || []);
      setCostCenters(dimensionsRes?.costCenters || []);
    } catch (error) {
      console.error('Failed to fetch dropdown data:', error);
    }
  }, []);

  // ─── Fetch Expenses ──────────────────────────────────────────
  // Pass explicit page/filter overrides — never rely on setState then fetch
  // (React state updates are async, so that always fetched the previous page).

  const fetchExpenses = useCallback(async (overrides: {
    page?: number;
    search?: string;
    status?: string;
    expenseType?: string;
    startDate?: string;
    endDate?: string;
  } = {}) => {
    setLoading(true);
    try {
      const page = overrides.page ?? 1;
      const search = overrides.search !== undefined ? overrides.search : searchTerm;
      const status = overrides.status !== undefined ? overrides.status : filter.status;
      const expenseType =
        overrides.expenseType !== undefined ? overrides.expenseType : filter.expenseType;
      const startDate = overrides.startDate !== undefined ? overrides.startDate : filter.startDate;
      const endDate = overrides.endDate !== undefined ? overrides.endDate : filter.endDate;

      const [response, statsRes] = await Promise.all([
        expenseService.getExpenses({
          page,
          limit: pagination.limit,
          search: search || undefined,
          status: status !== 'All' ? status : undefined,
          expenseType: expenseType !== 'All' ? expenseType : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined
        }),
        expenseService.getStats({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          status: status !== 'All' ? status : undefined,
          expenseType: expenseType !== 'All' ? expenseType : undefined
        }).catch(() => null)
      ]);

      setExpenses(response.data || []);
      setPagination(response.pagination);
      if (statsRes) {
        setStats(statsRes);
      } else if (response.stats) {
        setStats(response.stats);
      }
    } catch (error: any) {
      console.error('Failed to fetch expenses:', error);
      alert(error.message || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [filter, searchTerm, pagination.limit]);

  // ─── Load More ──────────────────────────────────────────────

  const loadMore = useCallback(async () => {
    if (!pagination.hasNext || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = pagination.page + 1;
      const response = await expenseService.getExpenses({
        page: nextPage,
        limit: pagination.limit,
        search: searchTerm || undefined,
        status: filter.status !== 'All' ? filter.status : undefined,
        expenseType: filter.expenseType !== 'All' ? filter.expenseType : undefined,
        startDate: filter.startDate || undefined,
        endDate: filter.endDate || undefined
      });

      setExpenses(prev => [...prev, ...(response.data || [])]);
      setPagination(response.pagination);
    } catch (error) {
      console.error('Failed to load more expenses:', error);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination.hasNext, pagination.page, pagination.limit, filter, searchTerm, loadingMore]);

  // ─── Initial Fetch ──────────────────────────────────────────

  useEffect(() => {
    fetchDropdownData();
    fetchExpenses({ page: 1, search: routedSearch || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount / routed search only
  }, [routedSearch]);

  // ─── Search ──────────────────────────────────────────────────

  const handleSearch = (query: string) => {
    setSearchTerm(query);
    fetchExpenses({ page: 1, search: query });
  };

  const clearSearch = () => {
    setSearchTerm('');
    fetchExpenses({ page: 1, search: '' });
  };

  // ─── Filter Changes ──────────────────────────────────────────

  const handleStatusChange = (status: string) => {
    setFilter(prev => ({ ...prev, status }));
    fetchExpenses({ page: 1, status });
  };

  const handleTypeChange = (type: string) => {
    setFilter(prev => ({ ...prev, expenseType: type }));
    fetchExpenses({ page: 1, expenseType: type });
  };

  const handleDateRangeChange = (start: string, end: string) => {
    setFilter(prev => ({ ...prev, startDate: start, endDate: end }));
    fetchExpenses({ page: 1, startDate: start, endDate: end });
  };

  const clearDateRange = () => {
    setFilter(prev => ({ ...prev, startDate: '', endDate: '' }));
    fetchExpenses({ page: 1, startDate: '', endDate: '' });
  };

  const handleRefresh = () => {
    fetchExpenses({ page: pagination.page });
  };

  const handlePageChange = (page: number) => {
    if (page < 1 || page > pagination.pages || page === pagination.page || loading) return;
    fetchExpenses({ page });
  };

  // ─── Create Expense ─────────────────────────────────────────

  const handleCreateExpense = async (data: any) => {
    setSubmitting(true);
    try {
      await expenseService.createExpense({
        ...data
      });
      setShowCreateForm(false);
      setEditingExpense(null);
      fetchExpenses({ page: 1 });
    } catch (error: any) {
      console.error('Failed to create expense:', error);
      alert(error.message || 'Failed to create expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateExpense = async (data: any) => {
    if (!editingExpense?.id) return;
    setSubmitting(true);
    try {
      await expenseService.updateExpense(editingExpense.id, data);
      setEditingExpense(null);
      setShowCreateForm(false);
      setViewingExpense(null);
      fetchExpenses({ page: 1 });
    } catch (error: any) {
      console.error('Failed to update expense:', error);
      alert(error.message || 'Failed to update expense');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditExpense = (expense: Expense) => {
    if (expense.status !== 'Draft') {
      alert('Only draft expenses can be edited. Posted or cancelled expenses cannot be changed.');
      return;
    }
    setViewingExpense(null);
    setShowCreateForm(false);
    setEditingExpense(expense);
  };

  // ─── Post Expense ────────────────────────────────────────────

  const handlePostExpense = async (id: string) => {
    setSubmitting(true);
    try {
      await expenseService.postExpense(id);
      setViewingExpense(null);
      fetchExpenses({ page: pagination.page });
    } catch (error: any) {
      console.error('Failed to post expense:', error);
      alert(error.message || 'Failed to post expense');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Delete Expense ──────────────────────────────────────────

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Delete this expense entry?')) return;
    setSubmitting(true);
    try {
      await expenseService.deleteExpense(id);
      setViewingExpense(null);
      fetchExpenses({ page: 1 });
    } catch (error: any) {
      console.error('Failed to delete expense:', error);
      alert(error.message || 'Failed to delete expense');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── View Expense Detail ─────────────────────────────────────

  const viewExpenseDetail = (expense: Expense) => {
    setViewingExpense(expense);
  };

  // ─── Helper Functions ──────────────────────────────────────

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Posted': return 'bg-green-100 text-green-700';
      case 'Draft': return 'bg-yellow-100 text-yellow-700';
      case 'Cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Posted': return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'Draft': return <Clock className="w-4 h-4 text-yellow-600" />;
      case 'Cancelled': return <Ban className="w-4 h-4 text-red-600" />;
      default: return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'Rent': return 'text-red-600 bg-red-50';
      case 'Utilities': return 'text-blue-600 bg-blue-50';
      case 'Salaries': return 'text-green-600 bg-green-50';
      case 'Marketing': return 'text-yellow-600 bg-yellow-50';
      case 'Office Supplies': return 'text-purple-600 bg-purple-50';
      case 'Travel': return 'text-orange-600 bg-orange-50';
      case 'Meals': return 'text-teal-600 bg-teal-50';
      case 'Insurance': return 'text-cyan-600 bg-cyan-50';
      case 'Maintenance': return 'text-lime-600 bg-lime-50';
      case 'Software': return 'text-indigo-600 bg-indigo-50';
      case 'Taxes': return 'text-pink-600 bg-pink-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'Rent': return HomeIcon;
      case 'Utilities': return Bolt;
      case 'Salaries': return UsersIcon;
      case 'Marketing': return Megaphone;
      case 'Office Supplies': return Package;
      case 'Travel': return Plane;
      case 'Meals': return Utensils;
      case 'Insurance': return Security;
      case 'Maintenance': return Build;
      case 'Software': return Computer;
      case 'Taxes': return ReceiptIcon2;
      default: return ReceiptIcon;
    }
  };

  const formatCurrency = (amount: number) => {
    return `${currencySymbol} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  // ─── RENDER ──────────────────────────────────────────────────

  return (
    <div className="space-y-4 md:space-y-6">
      {(showCreateForm || editingExpense) ? (
        <CreateExpenseForm
          expenseAccounts={expenseAccounts}
          vendors={vendors}
          bankAccounts={bankAccounts}
          departments={departments}
          costCenters={costCenters}
          paymentMethods={paymentMethods}
          expenseTypeOptions={expenseTypeOptions.filter(t => t !== 'All')}
          initialData={editingExpense}
          onCancel={() => {
            setShowCreateForm(false);
            setEditingExpense(null);
          }}
          onSave={editingExpense ? handleUpdateExpense : handleCreateExpense}
          submitting={submitting}
          formatCurrency={formatCurrency}
          currencySymbol={currencySymbol}
        />
      ) : (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link href="/accounting/dashboard" className="p-2 hover:bg-gray-100 rounded-lg transition-all">
                <ArrowLeft className="w-5 h-5 text-gray-500" />
              </Link>
              <div>
                <h2 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                  <TrendingDown className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
                  Expense Payments
                  <span className="text-xs md:text-sm font-normal text-gray-400 ml-1 md:ml-2">
                    ({pagination.total} entries)
                  </span>
                </h2>
                <p className="text-xs text-gray-500 mt-1 ml-8 md:ml-9">
                  Normal money-out (supplier or other) — not against a purchase invoice
                </p>
              </div>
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
                onClick={() => {
                  setEditingExpense(null);
                  setShowCreateForm(true);
                }}
                className="flex items-center gap-1 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all shadow-lg shadow-[#014582]/25"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">New Payment</span>
                <span className="sm:hidden">Add</span>
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 md:gap-4">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Total Expense</p>
              <p className="text-lg md:text-xl font-bold text-red-600 mt-0.5 md:mt-1">{formatCurrency(stats.totalExpense)}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">This Month</p>
              <p className="text-lg md:text-xl font-bold text-blue-600 mt-0.5 md:mt-1">{formatCurrency(stats.thisMonth)}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">This Week</p>
              <p className="text-lg md:text-xl font-bold text-purple-600 mt-0.5 md:mt-1">{formatCurrency(stats.thisWeek)}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Total Tax</p>
              <p className="text-lg md:text-xl font-bold text-orange-600 mt-0.5 md:mt-1">{formatCurrency(stats.totalTax)}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Records</p>
              <p className="text-lg md:text-xl font-bold text-gray-800 mt-0.5 md:mt-1">{stats.totalCount}</p>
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
                  placeholder="Search expenses..."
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
                    value={filter.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="appearance-none w-full px-3 md:px-4 py-1.5 md:py-2 pr-8 md:pr-10 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 pointer-events-none" />
                </div>

                <div className="relative flex-1 sm:flex-none min-w-[100px]">
                  <select
                    value={filter.expenseType}
                    onChange={(e) => handleTypeChange(e.target.value)}
                    className="appearance-none w-full px-3 md:px-4 py-1.5 md:py-2 pr-8 md:pr-10 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                  >
                    {expenseTypeOptions.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 pointer-events-none" />
                </div>

                <div className="flex flex-wrap items-center gap-1 md:gap-2">
                  <input
                    type="date"
                    value={filter.startDate}
                    onChange={(e) => handleDateRangeChange(e.target.value, filter.endDate)}
                    className="px-2 md:px-3 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50 w-[120px] md:w-auto"
                    placeholder="From"
                  />
                  <span className="text-gray-400 text-xs md:text-sm hidden xs:inline">to</span>
                  <input
                    type="date"
                    value={filter.endDate}
                    onChange={(e) => handleDateRangeChange(filter.startDate, e.target.value)}
                    className="px-2 md:px-3 py-1.5 md:py-2 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50 w-[120px] md:w-auto"
                    placeholder="To"
                  />
                  {(filter.startDate || filter.endDate) && (
                    <button onClick={clearDateRange} className="p-1.5 hover:bg-gray-100 rounded-lg">
                      <X className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Expense List */}
          <div className="space-y-3 md:space-y-4">
            {loading && expenses.length === 0 ? (
              <div className="text-center py-8 md:py-12">
                <Loader2 className="w-6 h-6 md:w-8 md:h-8 mx-auto text-[#014582] animate-spin" />
                <p className="mt-2 text-xs md:text-sm text-gray-500">Loading expense entries...</p>
              </div>
            ) : expenses.length === 0 ? (
              <div className="text-center py-8 md:py-12 text-gray-400">
                <TrendingDown className="w-8 h-8 md:w-12 md:h-12 mx-auto mb-2 md:mb-3 text-gray-300" />
                <p className="text-sm md:text-lg font-medium text-gray-500">No expense records found</p>
                <p className="text-xs md:text-sm text-gray-400">Try adjusting your search or filters</p>
              </div>
            ) : (
              expenses.map((expense) => {
                const statusColor = getStatusColor(expense.status);
                const statusIcon = getStatusIcon(expense.status);
                const typeColor = getTypeColor(expense.expenseType);
                const Icon = getTypeIcon(expense.expenseType);

                return (
                  <div
                    key={expense.id}
                    className="bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all cursor-pointer"
                    onClick={() => viewExpenseDetail(expense)}
                  >
                    <div className="p-3 md:p-4">
                      <div className="flex items-center gap-3 md:gap-4">
                        <div className={`p-2 md:p-2.5 rounded-xl ${typeColor}`}>
                          <Icon className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-gray-800 text-sm md:text-base truncate">{expense.expenseNumber}</p>
                            <span className={`text-[10px] md:text-xs font-semibold px-1.5 md:px-2.5 py-0.5 md:py-1 rounded-full flex items-center gap-1 ${statusColor}`}>
                              {statusIcon}
                              <span className="hidden xs:inline">{expense.status}</span>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 md:gap-2 mt-0.5">
                            <span className="text-[10px] md:text-xs font-medium text-gray-500">{expense.expenseType}</span>
                            {expense.vendorName && (
                              <>
                                <span className="text-[10px] md:text-xs text-gray-300">•</span>
                                <span className="text-[10px] md:text-xs text-gray-500">{expense.vendorName}</span>
                              </>
                            )}
                            <span className="text-[10px] md:text-xs text-gray-300">•</span>
                            <span className="text-[10px] md:text-xs text-gray-400">{expense.paymentMethod}</span>
                            <span className="text-[10px] md:text-xs text-gray-300">•</span>
                            <span className="text-[10px] md:text-xs text-gray-400">{formatDate(expense.date)}</span>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0 flex items-center gap-2">
                          <div>
                            <p className="text-sm md:text-base font-bold text-red-600">{formatCurrency(expense.totalAmount)}</p>
                            <p className="text-[10px] md:text-xs text-gray-400">{expense.items?.length || 0} items</p>
                          </div>
                          {expense.status === 'Draft' && (
                            <button
                              type="button"
                              title="Edit expense"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditExpense(expense);
                              }}
                              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:text-[#014582] hover:border-[#014582]/40 hover:bg-[#014582]/5 transition-all"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Load More */}
          {pagination.hasNext && expenses.length > 0 && (
            <div className="flex justify-center py-3 md:py-4">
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

      {/* Expense Detail Modal */}
      {viewingExpense && (
        <ExpenseDetailModal
          expense={viewingExpense}
          onClose={() => setViewingExpense(null)}
          onPost={handlePostExpense}
          onDelete={handleDeleteExpense}
          onEdit={startEditExpense}
          formatCurrency={formatCurrency}
          formatDate={formatDate}
          getStatusColor={getStatusColor}
          getStatusIcon={getStatusIcon}
          getTypeColor={getTypeColor}
          getTypeIcon={getTypeIcon}
          submitting={submitting}
          currencySymbol={currencySymbol}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CREATE EXPENSE FORM
// ═══════════════════════════════════════════════════════════════

function toInputDate(value?: string) {
  if (!value) return new Date().toISOString().split('T')[0];
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().split('T')[0];
  return d.toISOString().split('T')[0];
}

function SearchableSelect({
  label,
  value,
  onChange,
  options,
  placeholder = 'Select...',
  optional = true,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  options: Array<{ id: string; label: string }>;
  placeholder?: string;
  optional?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="relative">
      <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">
        {label}{optional ? ' (optional)' : ''}
      </label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm bg-gray-50 text-left focus:ring-2 focus:ring-[#014582] outline-none"
      >
        <span className={selected ? 'text-gray-800' : 'text-gray-400'}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-[#014582] outline-none"
            />
          </div>
          <div className="max-h-44 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setQuery('');
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs text-gray-400 hover:bg-gray-50"
            >
              — None —
            </button>
            {filtered.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChange(opt.id);
                  setQuery('');
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs hover:bg-[#014582]/5 ${
                  opt.id === value ? 'bg-[#014582]/10 text-[#014582] font-semibold' : 'text-gray-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-3 py-2 text-xs text-gray-400">No matches</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CreateExpenseForm({
  expenseAccounts,
  vendors,
  bankAccounts,
  departments = [],
  costCenters = [],
  paymentMethods,
  expenseTypeOptions,
  initialData = null,
  onCancel,
  onSave,
  submitting,
  formatCurrency,
  currencySymbol
}: any) {
  const isEdit = Boolean(initialData?.id);
  const initialPartyType: 'none' | 'supplier' | 'other' = initialData?.vendorId
    ? 'supplier'
    : initialData?.vendorName
      ? 'other'
      : 'none';

  const [formData, setFormData] = useState({
    date: toInputDate(initialData?.date),
    expenseType: initialData?.expenseType || 'Utilities',
    expenseAccountId: initialData?.expenseAccountId || initialData?.expenseAccount?.id || '',
    partyType: initialPartyType as 'none' | 'supplier' | 'other',
    vendorId: initialData?.vendorId || '',
    vendorName: initialData?.vendorName || '',
    description: initialData?.description || '',
    reference: initialData?.reference || '',
    paymentMethod: initialData?.paymentMethod || 'Bank Transfer',
    bankAccountId: initialData?.bankAccountId || '',
    taxRate: 0,
    departmentId: initialData?.departmentId || initialData?.department?.id || '',
    costCenterId: initialData?.costCenterId || initialData?.costCenter?.id || '',
  });

  const [simpleAmount, setSimpleAmount] = useState(
    Number(initialData?.amount) ||
      Number(initialData?.totalAmount) ||
      0
  );
  const [attachments, setAttachments] = useState<ExpenseAttachment[]>(
    Array.isArray(initialData?.attachments) ? initialData.attachments : []
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  // Standalone money payment (no purchase invoice link)
  const total = simpleAmount;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    setError('');
    try {
      const uploaded: ExpenseAttachment[] = [];
      for (const file of Array.from(files)) {
        const result = await expenseService.uploadAttachment(file);
        uploaded.push(result);
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err: any) {
      setError(err.message || 'Failed to upload attachment');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.expenseAccountId) {
      setError('Please select an expense account');
      return;
    }
    if (!formData.description.trim()) {
      setError('Description is required');
      return;
    }
    if (simpleAmount <= 0) {
      setError('Please enter a valid amount');
      return;
    }
    if (formData.paymentMethod !== 'Cash' && !formData.bankAccountId) {
      setError(`Please select a bank account for ${formData.paymentMethod}`);
      return;
    }
    if (formData.partyType === 'supplier' && !formData.vendorId) {
      setError('Select a supplier, or switch Paid To to Other / None');
      return;
    }
    if (formData.partyType === 'other' && !formData.vendorName.trim()) {
      setError('Enter the party name money was paid to');
      return;
    }
    setError('');

    const partyVendorId = formData.partyType === 'supplier' ? formData.vendorId : '';
    const partyVendorName =
      formData.partyType === 'supplier'
        ? vendors.find((v: any) => (v.id || v._id) === formData.vendorId)?.name || ''
        : formData.partyType === 'other'
          ? formData.vendorName.trim()
          : '';

    onSave({
      date: formData.date,
      expenseType: formData.expenseType,
      expenseAccountId: formData.expenseAccountId,
      vendorId: partyVendorId || null,
      vendorName: partyVendorName,
      items: [],
      amount: simpleAmount,
      taxRate: 0,
      description: formData.description.trim(),
      reference: formData.reference,
      paymentMethod: formData.paymentMethod,
      bankAccountId: formData.paymentMethod !== 'Cash' ? formData.bankAccountId : undefined,
      departmentId: formData.departmentId || undefined,
      costCenterId: formData.costCenterId || undefined,
      attachments: attachments.length > 0 ? attachments : undefined,
    });
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="flex items-center justify-between px-4 md:px-6 py-3 md:py-4 border-b border-gray-100 bg-gray-50">
        <div className="flex items-center gap-2 md:gap-3">
          <TrendingDown className="w-4 h-4 md:w-5 md:h-5 text-[#014582]" />
          <div>
            <h2 className="text-base md:text-lg font-bold text-gray-800">
              {isEdit ? `Edit Payment${initialData?.expenseNumber ? ` · ${initialData.expenseNumber}` : ''}` : 'Money Payment'}
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Standalone cash/bank payment — not linked to a purchase invoice
            </p>
          </div>
        </div>
        <button onClick={onCancel} className="p-1.5 md:p-2 hover:bg-gray-200 rounded-lg transition-all">
          <X className="w-4 h-4 md:w-5 md:h-5 text-gray-500" />
        </button>
      </div>

      <div className="p-4 md:p-6 max-h-[600px] md:max-h-[700px] overflow-y-auto">
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Date */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Date</label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
              required
            />
          </div>

          {/* Expense Type */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Expense Type *</label>
            <select
              value={formData.expenseType}
              onChange={(e) => setFormData(prev => ({ ...prev, expenseType: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
            >
              {expenseTypeOptions.map((type: string) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          {/* Expense Account */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Expense Account *</label>
            <select
              value={formData.expenseAccountId}
              onChange={(e) => setFormData(prev => ({ ...prev, expenseAccountId: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
            >
              <option value="">Select expense account...</option>
              {expenseAccounts.map((acc: any) => (
                <option key={acc.id || acc._id} value={acc.id || acc._id}>
                  {acc.code} - {acc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Paid To — optional party, no invoice */}
          <div className="space-y-2 rounded-lg border border-gray-100 bg-slate-50/70 p-3">
            <label className="block text-xs md:text-sm font-semibold text-gray-700">Paid To</label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'none', label: 'None / General' },
                  { key: 'supplier', label: 'Supplier' },
                  { key: 'other', label: 'Other party' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      partyType: opt.key,
                      vendorId: opt.key === 'supplier' ? prev.vendorId : '',
                      vendorName: opt.key === 'other' ? prev.vendorName : '',
                    }))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    formData.partyType === opt.key
                      ? 'bg-[#014582] text-white border-[#014582]'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-[#014582]/40'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {formData.partyType === 'supplier' ? (
              <select
                value={formData.vendorId}
                onChange={(e) => setFormData((prev) => ({ ...prev, vendorId: e.target.value }))}
                className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-white"
              >
                <option value="">Select supplier…</option>
                {vendors.map((vendor: any) => (
                  <option key={vendor.id || vendor._id} value={vendor.id || vendor._id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
            ) : null}
            {formData.partyType === 'other' ? (
              <input
                type="text"
                value={formData.vendorName}
                onChange={(e) => setFormData((prev) => ({ ...prev, vendorName: e.target.value }))}
                placeholder="Payee / party name"
                className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-white"
              />
            ) : null}
            <p className="text-[11px] text-gray-400">
              For bill settlements use Purchase Payments. This payment does not settle any purchase invoice.
            </p>
          </div>

          {/* Department & Cost Center (optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SearchableSelect
              label="Department"
              value={formData.departmentId}
              onChange={(id) => setFormData((prev) => ({ ...prev, departmentId: id }))}
              options={(departments || []).map((d: ExpenseDimension) => ({
                id: d.id,
                label: d.name,
              }))}
              placeholder="Select department..."
            />
            <div>
              <SearchableSelect
                label="Cost Center"
                value={formData.costCenterId}
                onChange={(id) => setFormData((prev) => ({ ...prev, costCenterId: id }))}
                options={(costCenters || []).map((c: ExpenseDimension) => ({
                  id: c.id,
                  label: c.code ? `${c.code} — ${c.name}` : c.name,
                }))}
                placeholder="Select cost center..."
              />
              {(!costCenters || costCenters.length === 0) && (
                <p className="mt-1 text-[11px] text-gray-400">
                  No cost centers yet —{' '}
                  <a href="/accounting/cost-centers" className="text-[#014582] underline font-medium">
                    create them here
                  </a>
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Amount *</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-xs md:text-sm">{currencySymbol}</span>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={simpleAmount || ''}
                onChange={(e) => setSimpleAmount(parseFloat(e.target.value) || 0)}
                className="w-full pl-9 md:pl-10 pr-3 md:pr-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                required
              />
            </div>
          </div>

          {/* Total Amount */}
          <div className="p-3 bg-[#014582]/5 border border-[#014582]/20 rounded-lg">
            <div className="flex justify-between text-sm font-bold">
              <span>Payment Total</span>
              <span className="text-[#014582]">{formatCurrency(total)}</span>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Description *</label>
            <textarea
              rows={2}
              placeholder="e.g., Electricity bill — Nov 2026"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50 resize-none"
              required
            />
          </div>

          {/* Reference */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Reference</label>
            <input
              type="text"
              placeholder="e.g., EXP-001"
              value={formData.reference}
              onChange={(e) => setFormData(prev => ({ ...prev, reference: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
            />
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Payment Method</label>
            <select
              value={formData.paymentMethod}
              onChange={(e) => setFormData(prev => ({ ...prev, paymentMethod: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
            >
              {paymentMethods.map((method: string) => (
                <option key={method} value={method}>{method}</option>
              ))}
            </select>
          </div>

          {/* Bank Account */}
          {formData.paymentMethod !== 'Cash' && (
            <div>
              <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Bank Account *</label>
              <select
                value={formData.bankAccountId}
                onChange={(e) => setFormData(prev => ({ ...prev, bankAccountId: e.target.value }))}
                className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                required
              >
                <option value="">Select bank account...</option>
                {bankAccounts.map((acc: any) => (
                  <option key={acc.id || acc._id} value={acc.id || acc._id}>
                    {acc.accountName}{acc.iban ? ` · ${acc.iban}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Attachments (optional) */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">
              Attachments (optional)
            </label>
            <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-gray-200 rounded-lg cursor-pointer hover:border-[#014582]/40 hover:bg-[#014582]/5 transition-all">
              {uploading ? (
                <Loader2 className="w-4 h-4 text-[#014582] animate-spin" />
              ) : (
                <Upload className="w-4 h-4 text-[#014582]" />
              )}
              <span className="text-xs md:text-sm text-gray-600">
                {uploading ? 'Uploading...' : 'Upload receipt or files'}
              </span>
              <input
                type="file"
                multiple
                className="hidden"
                onChange={handleFileSelect}
                disabled={uploading || submitting}
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
              />
            </label>
            {attachments.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {attachments.map((att, index) => (
                  <li
                    key={`${att.fileUrl}-${index}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-gray-50 rounded-lg border border-gray-100"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip className="w-3.5 h-3.5 text-[#014582] flex-shrink-0" />
                      <a
                        href={att.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#014582] hover:underline truncate"
                      >
                        {att.fileName || 'Attachment'}
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(index)}
                      className="p-1 text-gray-400 hover:text-red-500"
                      title="Remove"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-end gap-2 sm:gap-3 pt-3 md:pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={onCancel}
              className="w-full sm:w-auto px-4 md:px-6 py-2 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm font-medium text-gray-600 hover:bg-gray-50 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-4 md:px-6 py-2 md:py-2.5 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#014582]/25 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 md:w-4 md:h-4 animate-spin" /> : <Save className="w-3.5 h-3.5 md:w-4 md:h-4" />}
              {isEdit ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// EXPENSE DETAIL MODAL
// ═══════════════════════════════════════════════════════════════

function ExpenseDetailModal({
  expense,
  onClose,
  onPost,
  onDelete,
  onEdit,
  formatCurrency,
  formatDate,
  getStatusColor,
  getStatusIcon,
  getTypeColor,
  getTypeIcon,
  submitting,
  currencySymbol,
}: any) {
  const Icon = getTypeIcon(expense.expenseType);
  const typeColor = getTypeColor(expense.expenseType);
  const canEdit = expense.status === 'Draft';
  const reportRef = useRef<HTMLDivElement>(null);
  const [branding, setBranding] = useState<PdfBranding | null>(null);
  const [exporting, setExporting] = useState<'print' | 'pdf' | null>(null);

  useEffect(() => {
    void loadPdfBranding()
      .then(setBranding)
      .catch(() => setBranding(null));
  }, []);

  const voucherData: MoneyVoucherData = {
    kind: 'expense',
    number: expense.expenseNumber,
    date: expense.date,
    status: expense.status,
    typeLabel: expense.expenseType,
    partyName: expense.vendorName || '',
    accountLabel: 'Expense Account',
    accountCodeName: expense.expenseAccount
      ? `${expense.expenseAccount.code} - ${expense.expenseAccount.name}`
      : undefined,
    paymentMethod: expense.paymentMethod,
    bankAccountName: expense.bankAccount?.accountName || expense.bankAccount?.bankName,
    reference: expense.reference,
    description: expense.description,
    departmentName: expense.department?.name || undefined,
    costCenterName: expense.costCenter?.code
      ? `${expense.costCenter.code} — ${expense.costCenter.name}`
      : expense.costCenter?.name || undefined,
    currencySymbol,
    subtotal: expense.subtotal,
    taxRate: expense.taxRate,
    taxAmount: expense.taxAmount,
    totalAmount: expense.totalAmount,
    items: expense.items || [],
  };

  const handlePrint = async () => {
    if (!reportRef.current) return;
    setExporting('print');
    try {
      if (!branding) {
        const loaded = await loadPdfBranding();
        setBranding(loaded);
      }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await printMoneyVoucher(reportRef.current, `Expense Payment ${expense.expenseNumber}`);
    } catch (err: any) {
      alert(err?.message || 'Print failed');
    } finally {
      setTimeout(() => setExporting(null), 600);
    }
  };

  const handlePdf = async () => {
    setExporting('pdf');
    try {
      await downloadMoneyVoucherPdf(voucherData);
    } catch (err: any) {
      alert(err?.message || 'PDF export failed');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 md:p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between px-4 md:px-6 py-4 md:py-5 border-b border-gray-100 bg-gradient-to-r from-[#014582]/5 to-transparent">
          <div className="flex items-start gap-3 md:gap-4">
            <div className={`p-2 md:p-2.5 rounded-xl ${typeColor}`}>
              <Icon className="w-5 h-5 md:w-6 md:h-6" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-gray-900">{expense.expenseNumber}</h2>
              <div className="flex flex-wrap items-center gap-1 md:gap-2 mt-1">
                <span className={`text-[10px] md:text-xs font-semibold px-2 md:px-2.5 py-0.5 md:py-1 rounded-full flex items-center gap-1 ${getStatusColor(expense.status)}`}>
                  {getStatusIcon(expense.status)}
                  {expense.status}
                </span>
                <span className="text-[10px] md:text-xs text-gray-400">•</span>
                <span className="text-[10px] md:text-xs text-gray-500">{expense.expenseType}</span>
                <span className="text-[10px] md:text-xs text-gray-400">•</span>
                <span className="text-[10px] md:text-xs text-gray-500">{formatDate(expense.date)}</span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 md:p-2 hover:bg-gray-100 rounded-lg transition-all flex-shrink-0">
            <X className="w-4 h-4 md:w-5 md:h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-4 md:p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          <div className="grid grid-cols-2 gap-3 md:gap-4 mb-4">
            <div className="bg-red-50 rounded-xl p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-500">Total Amount</p>
              <p className="text-lg md:text-xl font-bold text-red-600">{formatCurrency(expense.totalAmount)}</p>
            </div>
            <div className="bg-blue-50 rounded-xl p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-500">Subtotal</p>
              <p className="text-lg md:text-xl font-bold text-blue-600">{formatCurrency(expense.subtotal)}</p>
            </div>
          </div>

          <div className="space-y-3">
            {expense.vendorName && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Paid To</span>
                <span className="text-sm font-medium text-gray-800">{expense.vendorName}</span>
              </div>
            )}
            {expense.expenseAccount && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Expense Account</span>
                <span className="text-sm font-medium text-gray-800">
                  {expense.expenseAccount.code} - {expense.expenseAccount.name}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between py-2 border-b border-gray-50">
              <span className="text-xs text-gray-400 font-medium">Payment Method</span>
              <span className="text-sm font-medium text-gray-800">{expense.paymentMethod}</span>
            </div>
            {expense.reference && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Reference</span>
                <span className="text-sm font-medium text-gray-800">{expense.reference}</span>
              </div>
            )}
            {expense.description && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Description</span>
                <span className="text-sm font-medium text-gray-800">{expense.description}</span>
              </div>
            )}
            {(expense.department?.name || expense.departmentId) && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Department</span>
                <span className="text-sm font-medium text-gray-800">
                  {expense.department?.name || expense.departmentId}
                </span>
              </div>
            )}
            {(expense.costCenter?.name || expense.costCenterId) && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Cost Center</span>
                <span className="text-sm font-medium text-gray-800">
                  {expense.costCenter?.code
                    ? `${expense.costCenter.code} — ${expense.costCenter.name}`
                    : expense.costCenter?.name || expense.costCenterId}
                </span>
              </div>
            )}
          </div>

          {Array.isArray(expense.attachments) && expense.attachments.length > 0 && (
            <div className="border-t border-gray-100 pt-4 mt-4">
              <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-[#014582]" />
                Attachments
              </h4>
              <ul className="space-y-2">
                {expense.attachments.map((att: ExpenseAttachment, index: number) => (
                  <li key={att.id || `${att.fileUrl}-${index}`}>
                    <a
                      href={att.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-[#014582] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {att.fileName || 'View file'}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {expense.items?.length > 0 && (
            <div className="border-t border-gray-100 pt-4 mt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-gray-700">Items</h4>
                <span className="text-xs text-gray-400">{expense.items.length} items</span>
              </div>
              <div className="space-y-2">
                {expense.items.map((item: any, index: number) => (
                  <div key={index} className="flex items-center justify-between py-2 border-b border-gray-50">
                    <div>
                      <p className="text-sm font-medium text-gray-800">{item.description}</p>
                      <p className="text-xs text-gray-400">{item.quantity} × {formatCurrency(item.unitPrice)}</p>
                    </div>
                    <p className="text-sm font-semibold text-red-600">{formatCurrency(item.amount)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-gray-100 pt-4 mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handlePrint()}
              disabled={!!exporting}
              className="flex-1 min-w-[110px] px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {exporting === 'print' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
              Print
            </button>
            <button
              type="button"
              onClick={() => void handlePdf()}
              disabled={!!exporting}
              className="flex-1 min-w-[110px] px-4 py-2.5 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a] transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {exporting === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              PDF
            </button>
            {expense.status === 'Draft' && (
              <>
                {canEdit && (
                  <button
                    onClick={() => onEdit?.(expense)}
                    disabled={submitting || !!exporting}
                    className="flex-1 min-w-[110px] px-4 py-2.5 border border-[#014582] text-[#014582] rounded-lg text-sm font-semibold hover:bg-[#014582]/5 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Edit className="w-4 h-4" />
                    Edit
                  </button>
                )}
                <button
                  onClick={() => onPost(expense.id)}
                  disabled={submitting || !!exporting}
                  className="flex-1 min-w-[110px] px-4 py-2.5 bg-green-500 text-white rounded-lg text-sm font-semibold hover:bg-green-600 transition-all disabled:opacity-50"
                >
                  Post Expense
                </button>
                <button
                  onClick={() => onDelete(expense.id)}
                  disabled={submitting || !!exporting}
                  className="flex-1 min-w-[110px] px-4 py-2.5 border border-red-500 text-red-500 rounded-lg text-sm font-semibold hover:bg-red-50 transition-all disabled:opacity-50"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="fixed left-[-10000px] top-0" aria-hidden>
        <MoneyVoucherReport ref={reportRef} data={voucherData} branding={branding} />
      </div>
    </div>
  );
}
export function ExpensesPage() {
  return (
    <Suspense fallback={null}>
      <ExpensesPageInner />
    </Suspense>
  );
}

export default ExpensesPage;
