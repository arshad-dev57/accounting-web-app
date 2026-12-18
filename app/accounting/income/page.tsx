'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCurrency } from '../../../lib/currency-context';
import Link from 'next/link';
import {
  ArrowLeft, Search, Plus, Eye, TrendingUp, Users,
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
  TrendingDown, Edit, Archive, MoreVertical, Info, Layers,
  BookOpen, FileSpreadsheet, FileText as FileTextIcon,
  PlusCircle, MinusCircle, List, Scale,
  Filter as FilterIcon, Calendar as CalendarIcon,
  Download as DownloadIcon, Printer as PrinterIcon,
  Eye as EyeIcon, EyeOff, ChevronUp, ChevronDown as ChevronDownIcon,
  History, Building as BuildingIcon, Hash,
  Banknote as BanknoteIcon, CreditCard, Handshake, Home, ShoppingBag,
  Receipt as ReceiptIcon, Briefcase, DollarSign as DollarSignIcon
} from 'lucide-react';
import { incomeService, Income, IncomeStats, IncomeAccount, Customer, BankAccount } from '../../api/income/service';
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
  incomeType: string;
  startDate: string;
  endDate: string;
}

interface IncomeItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}


function IncomePageInner() {
  const routedSearch = useSearchParams().get('search') || '';
  const [incomes, setIncomes] = useState<Income[]>([]);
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
  const [stats, setStats] = useState<IncomeStats>({
    totalIncome: 0,
    totalTax: 0,
    totalCount: 0,
    thisMonth: 0,
    thisWeek: 0,
    byType: {}
  });
  const [filter, setFilter] = useState<FilterState>({
    status: 'All',
    incomeType: 'All',
    startDate: '',
    endDate: ''
  });
  const [viewingIncome, setViewingIncome] = useState<Income | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [incomeAccounts, setIncomeAccounts] = useState<IncomeAccount[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);

  const { symbol: currencySymbol } = useCurrency();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const statusOptions = ['All', 'Draft', 'Posted', 'Cancelled'];
  const incomeTypeOptions = ['All', 'Sales', 'Services', 'Interest Income', 'Rental Income', 'Dividend Income', 'Other Income'];
  const paymentMethods = ['Cash', 'Bank Transfer', 'Cheque', 'Credit Card'];

  // ─── Fetch Dropdown Data ─────────────────────────────────────

  const fetchDropdownData = useCallback(async () => {
    try {
      const [accountsRes, customersRes, bankRes] = await Promise.all([
        incomeService.getIncomeAccounts(),
        incomeService.getCustomers(),
        incomeService.getBankAccounts()
      ]);
      setIncomeAccounts(accountsRes || []);
      setCustomers(customersRes || []);
      setBankAccounts(bankRes || []);
    } catch (error) {
      console.error('Failed to fetch dropdown data:', error);
    }
  }, []);

  // Pass explicit overrides — never rely on setState then fetch (stale search/page).
  const fetchIncomes = useCallback(async (overrides: {
    page?: number;
    search?: string;
    status?: string;
    incomeType?: string;
    startDate?: string;
    endDate?: string;
  } = {}) => {
    setLoading(true);
    try {
      const page = overrides.page ?? 1;
      const search = overrides.search !== undefined ? overrides.search : searchTerm;
      const status = overrides.status !== undefined ? overrides.status : filter.status;
      const incomeType =
        overrides.incomeType !== undefined ? overrides.incomeType : filter.incomeType;
      const startDate = overrides.startDate !== undefined ? overrides.startDate : filter.startDate;
      const endDate = overrides.endDate !== undefined ? overrides.endDate : filter.endDate;

      const [response, statsRes] = await Promise.all([
        incomeService.getIncomes({
          page,
          limit: pagination.limit,
          search: search || undefined,
          status: status !== 'All' ? status : undefined,
          incomeType: incomeType !== 'All' ? incomeType : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined
        }),
        incomeService.getStats({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          status: status !== 'All' ? status : undefined,
          incomeType: incomeType !== 'All' ? incomeType : undefined
        }).catch(() => null)
      ]);

      setIncomes(response.data || []);
      setPagination(response.pagination);
      if (statsRes) {
        setStats(statsRes);
      } else if (response.stats) {
        setStats(response.stats);
      }
    } catch (error: any) {
      console.error('Failed to fetch incomes:', error);
      alert(error.message || 'Failed to load incomes');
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
      const response = await incomeService.getIncomes({
        page: nextPage,
        limit: pagination.limit,
        search: searchTerm || undefined,
        status: filter.status !== 'All' ? filter.status : undefined,
        incomeType: filter.incomeType !== 'All' ? filter.incomeType : undefined,
        startDate: filter.startDate || undefined,
        endDate: filter.endDate || undefined
      });

      setIncomes(prev => [...prev, ...(response.data || [])]);
      setPagination(response.pagination);
    } catch (error) {
      console.error('Failed to load more incomes:', error);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination.hasNext, pagination.page, pagination.limit, filter, searchTerm, loadingMore]);

  // ─── Initial Fetch ──────────────────────────────────────────

  useEffect(() => {
    fetchDropdownData();
    setSearchTerm(routedSearch);
    fetchIncomes({ page: 1, search: routedSearch || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount / routed search only
  }, [routedSearch]);

  // ─── Search ──────────────────────────────────────────────────

  const handleSearch = (query: string) => {
    setSearchTerm(query);
    fetchIncomes({ page: 1, search: query });
  };

  const clearSearch = () => {
    setSearchTerm('');
    fetchIncomes({ page: 1, search: '' });
  };

  // ─── Filter Changes ──────────────────────────────────────────

  const handleStatusChange = (status: string) => {
    setFilter(prev => ({ ...prev, status }));
    fetchIncomes({ page: 1, status });
  };

  const handleTypeChange = (type: string) => {
    setFilter(prev => ({ ...prev, incomeType: type }));
    fetchIncomes({ page: 1, incomeType: type });
  };

  const handleDateRangeChange = (start: string, end: string) => {
    setFilter(prev => ({ ...prev, startDate: start, endDate: end }));
    fetchIncomes({ page: 1, startDate: start, endDate: end });
  };

  const clearDateRange = () => {
    setFilter(prev => ({ ...prev, startDate: '', endDate: '' }));
    fetchIncomes({ page: 1, startDate: '', endDate: '' });
  };

  const handleRefresh = () => {
    fetchIncomes({ page: 1 });
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, page }));
    fetchIncomes({ page });
  };

  // ─── Create Income ─────────────────────────────────────────

  const handleCreateIncome = async (data: any) => {
    setSubmitting(true);
    try {
      await incomeService.createIncome({
        ...data
      });
      setShowCreateForm(false);
      setEditingIncome(null);
      fetchIncomes({ page: 1 });
    } catch (error: any) {
      console.error('Failed to create income:', error);
      alert(error.message || 'Failed to create income');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateIncome = async (data: any) => {
    if (!editingIncome?.id) return;
    setSubmitting(true);
    try {
      await incomeService.updateIncome(editingIncome.id, data);
      setEditingIncome(null);
      setShowCreateForm(false);
      setViewingIncome(null);
      fetchIncomes({ page: 1 });
    } catch (error: any) {
      console.error('Failed to update income:', error);
      alert(error.message || 'Failed to update income');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditIncome = (income: Income) => {
    if (income.status === 'Cancelled') {
      alert('Cancelled income cannot be edited');
      return;
    }
    setViewingIncome(null);
    setShowCreateForm(false);
    setEditingIncome(income);
  };

  const handlePostIncome = async (id: string) => {
    setSubmitting(true);
    try {
      await incomeService.postIncome(id);
      setViewingIncome(null);
      fetchIncomes({ page: 1 });
    } catch (error: any) {
      console.error('Failed to post income:', error);
      alert(error.message || 'Failed to post income');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIncome = async (id: string) => {
    if (!confirm('Delete this income entry?')) return;
    setSubmitting(true);
    try {
      await incomeService.deleteIncome(id);
      setViewingIncome(null);
      fetchIncomes({ page: 1 });
    } catch (error: any) {
      console.error('Failed to delete income:', error);
      alert(error.message || 'Failed to delete income');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── View Income Detail ─────────────────────────────────────

  const viewIncomeDetail = (income: Income) => {
    setViewingIncome(income);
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
      case 'Sales': return 'text-emerald-600 bg-emerald-50';
      case 'Services': return 'text-blue-600 bg-blue-50';
      case 'Interest Income': return 'text-yellow-600 bg-yellow-50';
      case 'Rental Income': return 'text-orange-600 bg-orange-50';
      case 'Dividend Income': return 'text-purple-600 bg-purple-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'Sales': return ShoppingBag;
      case 'Services': return Handshake;
      case 'Interest Income': return TrendingUpIcon;
      case 'Rental Income': return Home;
      case 'Dividend Income': return DollarSignIcon;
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
      {(showCreateForm || editingIncome) ? (
        <CreateIncomeForm
          incomeAccounts={incomeAccounts}
          customers={customers}
          bankAccounts={bankAccounts}
          paymentMethods={paymentMethods}
          incomeTypeOptions={incomeTypeOptions.filter(t => t !== 'All')}
          initialData={editingIncome}
          onCancel={() => {
            setShowCreateForm(false);
            setEditingIncome(null);
          }}
          onSave={editingIncome ? handleUpdateIncome : handleCreateIncome}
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
                  <TrendingUp className="w-5 h-5 md:w-6 md:h-6 text-[#014582]" />
                  Income Receipts
                  <span className="text-xs md:text-sm font-normal text-gray-400 ml-1 md:ml-2">
                    ({pagination.total} entries)
                  </span>
                </h2>
                <p className="text-xs text-gray-500 mt-1 ml-8 md:ml-9">
                  Normal money-in (customer or other) — not against a sales invoice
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
                  setEditingIncome(null);
                  setShowCreateForm(true);
                }}
                className="flex items-center gap-1 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 bg-[#014582] text-white rounded-lg text-xs md:text-sm font-semibold hover:bg-[#01366a] transition-all shadow-lg shadow-[#014582]/25"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">New Receipt</span>
                <span className="sm:hidden">Add</span>
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 md:gap-4">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-400 font-medium">Total Income</p>
              <p className="text-lg md:text-xl font-bold text-green-600 mt-0.5 md:mt-1">{formatCurrency(stats.totalIncome)}</p>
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
                  placeholder="Search income..."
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
                    value={filter.incomeType}
                    onChange={(e) => handleTypeChange(e.target.value)}
                    className="appearance-none w-full px-3 md:px-4 py-1.5 md:py-2 pr-8 md:pr-10 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
                  >
                    {incomeTypeOptions.map((type) => (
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

          {/* Income List */}
          <div className="space-y-3 md:space-y-4">
            {loading && incomes.length === 0 ? (
              <div className="text-center py-8 md:py-12">
                <Loader2 className="w-6 h-6 md:w-8 md:h-8 mx-auto text-[#014582] animate-spin" />
                <p className="mt-2 text-xs md:text-sm text-gray-500">Loading income entries...</p>
              </div>
            ) : incomes.length === 0 ? (
              <div className="text-center py-8 md:py-12 text-gray-400">
                <TrendingUp className="w-8 h-8 md:w-12 md:h-12 mx-auto mb-2 md:mb-3 text-gray-300" />
                <p className="text-sm md:text-lg font-medium text-gray-500">No income records found</p>
                <p className="text-xs md:text-sm text-gray-400">Try adjusting your search or filters</p>
              </div>
            ) : (
              incomes.map((income) => {
                const statusColor = getStatusColor(income.status);
                const statusIcon = getStatusIcon(income.status);
                const typeColor = getTypeColor(income.incomeType);
                const Icon = getTypeIcon(income.incomeType);

                return (
                  <div
                    key={income.id}
                    className="bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all cursor-pointer"
                    onClick={() => viewIncomeDetail(income)}
                  >
                    <div className="p-3 md:p-4">
                      <div className="flex items-center gap-3 md:gap-4">
                        <div className={`p-2 md:p-2.5 rounded-xl ${typeColor}`}>
                          <Icon className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-gray-800 text-sm md:text-base truncate">{income.incomeNumber}</p>
                            <span className={`text-[10px] md:text-xs font-semibold px-1.5 md:px-2.5 py-0.5 md:py-1 rounded-full flex items-center gap-1 ${statusColor}`}>
                              {statusIcon}
                              <span className="hidden xs:inline">{income.status}</span>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 md:gap-2 mt-0.5">
                            <span className="text-[10px] md:text-xs font-medium text-gray-500">{income.incomeType}</span>
                            {income.customerName && (
                              <>
                                <span className="text-[10px] md:text-xs text-gray-300">•</span>
                                <span className="text-[10px] md:text-xs text-gray-500">{income.customerName}</span>
                              </>
                            )}
                            <span className="text-[10px] md:text-xs text-gray-300">•</span>
                            <span className="text-[10px] md:text-xs text-gray-400">{income.paymentMethod}</span>
                            <span className="text-[10px] md:text-xs text-gray-300">•</span>
                            <span className="text-[10px] md:text-xs text-gray-400">{formatDate(income.date)}</span>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0 flex items-center gap-2">
                          <div>
                            <p className="text-sm md:text-base font-bold text-green-600">{formatCurrency(income.totalAmount)}</p>
                            <p className="text-[10px] md:text-xs text-gray-400">{income.items?.length || 0} items</p>
                          </div>
                          {income.status !== 'Cancelled' && (
                            <button
                              type="button"
                              title="Edit income"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditIncome(income);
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
          {pagination.hasNext && incomes.length > 0 && (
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

      {/* Income Detail Modal */}
      {viewingIncome && (
        <IncomeDetailModal
          income={viewingIncome}
          onClose={() => setViewingIncome(null)}
          onPost={handlePostIncome}
          onDelete={handleDeleteIncome}
          onEdit={startEditIncome}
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
// CREATE INCOME FORM
// ═══════════════════════════════════════════════════════════════

function toInputDate(value?: string) {
  if (!value) return new Date().toISOString().split('T')[0];
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().split('T')[0];
  return d.toISOString().split('T')[0];
}

function CreateIncomeForm({
  incomeAccounts,
  customers,
  bankAccounts,
  paymentMethods,
  incomeTypeOptions,
  initialData = null,
  onCancel,
  onSave,
  submitting,
  formatCurrency,
  currencySymbol
}: any) {
  const isEdit = Boolean(initialData?.id);
  const initialPartyType: 'none' | 'customer' | 'other' = initialData?.customerId
    ? 'customer'
    : initialData?.customerName
      ? 'other'
      : 'none';

  const [formData, setFormData] = useState({
    date: toInputDate(initialData?.date),
    incomeType: initialData?.incomeType || 'Other Income',
    incomeAccountId: initialData?.incomeAccountId || initialData?.incomeAccount?.id || '',
    partyType: initialPartyType as 'none' | 'customer' | 'other',
    customerId: initialData?.customerId || '',
    customerName: initialData?.customerName || '',
    description: initialData?.description || '',
    reference: initialData?.reference || '',
    paymentMethod: initialData?.paymentMethod || 'Bank Transfer',
    bankAccountId: initialData?.bankAccountId || '',
    taxRate: 0
  });

  const [simpleAmount, setSimpleAmount] = useState(
    Number(initialData?.amount) ||
      Number(initialData?.totalAmount) ||
      0
  );
  const [error, setError] = useState('');

  // Standalone money receipt (no sales invoice link)
  const total = simpleAmount;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.incomeAccountId) {
      setError('Please select an income account');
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
    if (formData.partyType === 'customer' && !formData.customerId) {
      setError('Select a customer, or switch Received From to Other / None');
      return;
    }
    if (formData.partyType === 'other' && !formData.customerName.trim()) {
      setError('Enter the party name money was received from');
      return;
    }
    setError('');

    const partyCustomerId = formData.partyType === 'customer' ? formData.customerId : '';
    const partyCustomerName =
      formData.partyType === 'customer'
        ? customers.find((c: any) => (c.id || c._id) === formData.customerId)?.name || ''
        : formData.partyType === 'other'
          ? formData.customerName.trim()
          : '';

    onSave({
      date: formData.date,
      incomeType: formData.incomeType,
      incomeAccountId: formData.incomeAccountId,
      customerId: partyCustomerId || null,
      customerName: partyCustomerName,
      items: [],
      amount: simpleAmount,
      taxRate: 0,
      description: formData.description.trim(),
      reference: formData.reference,
      paymentMethod: formData.paymentMethod,
      bankAccountId: formData.paymentMethod !== 'Cash' ? formData.bankAccountId : undefined
    });
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="flex items-center justify-between px-4 md:px-6 py-3 md:py-4 border-b border-gray-100 bg-gray-50">
        <div className="flex items-center gap-2 md:gap-3">
          <TrendingUp className="w-4 h-4 md:w-5 md:h-5 text-[#014582]" />
          <div>
            <h2 className="text-base md:text-lg font-bold text-gray-800">
              {isEdit ? `Edit Receipt${initialData?.incomeNumber ? ` · ${initialData.incomeNumber}` : ''}` : 'Money Receipt'}
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Standalone cash/bank receipt — not linked to a sales invoice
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

          {/* Income Type */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Income Type *</label>
            <select
              value={formData.incomeType}
              onChange={(e) => setFormData(prev => ({ ...prev, incomeType: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
            >
              {incomeTypeOptions.map((type: string) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          {/* Income Account */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Income Account *</label>
            <select
              value={formData.incomeAccountId}
              onChange={(e) => setFormData(prev => ({ ...prev, incomeAccountId: e.target.value }))}
              className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50"
            >
              <option value="">Select income account...</option>
              {incomeAccounts.map((acc: any) => (
                <option key={acc.id || acc._id} value={acc.id || acc._id}>
                  {acc.code} - {acc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Received From — optional party, no invoice */}
          <div className="space-y-2 rounded-lg border border-gray-100 bg-slate-50/70 p-3">
            <label className="block text-xs md:text-sm font-semibold text-gray-700">Received From</label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'none', label: 'None / Walk-in' },
                  { key: 'customer', label: 'Customer' },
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
                      customerId: opt.key === 'customer' ? prev.customerId : '',
                      customerName: opt.key === 'other' ? prev.customerName : '',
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
            {formData.partyType === 'customer' ? (
              <select
                value={formData.customerId}
                onChange={(e) => setFormData((prev) => ({ ...prev, customerId: e.target.value }))}
                className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-white"
              >
                <option value="">Select customer…</option>
                {customers.map((cust: any) => (
                  <option key={cust.id || cust._id} value={cust.id || cust._id}>
                    {cust.name}
                  </option>
                ))}
              </select>
            ) : null}
            {formData.partyType === 'other' ? (
              <input
                type="text"
                value={formData.customerName}
                onChange={(e) => setFormData((prev) => ({ ...prev, customerName: e.target.value }))}
                placeholder="Party / payer name"
                className="w-full px-3 md:px-4 py-1.5 md:py-2.5 border border-gray-200 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-white"
              />
            ) : null}
            <p className="text-[11px] text-gray-400">
              For invoice collections use Sales Payments. This receipt does not settle any invoice.
            </p>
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
              <span>Receipt Total</span>
              <span className="text-[#014582]">{formatCurrency(total)}</span>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs md:text-sm font-semibold text-gray-700 mb-1.5">Description *</label>
            <textarea
              rows={2}
              placeholder="e.g., Consulting fee received — Nov 2026"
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
              placeholder="e.g., INV-001"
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
              {isEdit ? 'Update Income' : 'Save Income'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// INCOME DETAIL MODAL
// ═══════════════════════════════════════════════════════════════

function IncomeDetailModal({
  income,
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
  const Icon = getTypeIcon(income.incomeType);
  const typeColor = getTypeColor(income.incomeType);
  const canEdit = income.status !== 'Cancelled';
  const reportRef = useRef<HTMLDivElement>(null);
  const [branding, setBranding] = useState<PdfBranding | null>(null);
  const [exporting, setExporting] = useState<'print' | 'pdf' | null>(null);

  useEffect(() => {
    void loadPdfBranding()
      .then(setBranding)
      .catch(() => setBranding(null));
  }, []);

  const voucherData: MoneyVoucherData = {
    kind: 'income',
    number: income.incomeNumber,
    date: income.date,
    status: income.status,
    typeLabel: income.incomeType,
    partyName: income.customerName || '',
    accountLabel: 'Income Account',
    accountCodeName: income.incomeAccount
      ? `${income.incomeAccount.code} - ${income.incomeAccount.name}`
      : undefined,
    paymentMethod: income.paymentMethod,
    reference: income.reference,
    description: income.description,
    currencySymbol,
    subtotal: income.subtotal,
    taxRate: income.taxRate,
    taxAmount: income.taxAmount,
    totalAmount: income.totalAmount,
    items: income.items || [],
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
      await printMoneyVoucher(reportRef.current, `Income Receipt ${income.incomeNumber}`);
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
              <h2 className="text-lg md:text-xl font-bold text-gray-900">{income.incomeNumber}</h2>
              <div className="flex flex-wrap items-center gap-1 md:gap-2 mt-1">
                <span className={`text-[10px] md:text-xs font-semibold px-2 md:px-2.5 py-0.5 md:py-1 rounded-full flex items-center gap-1 ${getStatusColor(income.status)}`}>
                  {getStatusIcon(income.status)}
                  {income.status}
                </span>
                <span className="text-[10px] md:text-xs text-gray-400">•</span>
                <span className="text-[10px] md:text-xs text-gray-500">{income.incomeType}</span>
                <span className="text-[10px] md:text-xs text-gray-400">•</span>
                <span className="text-[10px] md:text-xs text-gray-500">{formatDate(income.date)}</span>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 md:p-2 hover:bg-gray-100 rounded-lg transition-all flex-shrink-0">
            <X className="w-4 h-4 md:w-5 md:h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-4 md:p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          <div className="grid grid-cols-2 gap-3 md:gap-4 mb-4">
            <div className="bg-green-50 rounded-xl p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-500">Total Amount</p>
              <p className="text-lg md:text-xl font-bold text-green-600">{formatCurrency(income.totalAmount)}</p>
            </div>
            <div className="bg-blue-50 rounded-xl p-3 md:p-4">
              <p className="text-[10px] md:text-xs text-gray-500">Subtotal</p>
              <p className="text-lg md:text-xl font-bold text-blue-600">{formatCurrency(income.subtotal)}</p>
            </div>
          </div>

          <div className="space-y-3">
            {income.customerName && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Received From</span>
                <span className="text-sm font-medium text-gray-800">{income.customerName}</span>
              </div>
            )}
            {income.incomeAccount && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Income Account</span>
                <span className="text-sm font-medium text-gray-800">
                  {income.incomeAccount.code} - {income.incomeAccount.name}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between py-2 border-b border-gray-50">
              <span className="text-xs text-gray-400 font-medium">Payment Method</span>
              <span className="text-sm font-medium text-gray-800">{income.paymentMethod}</span>
            </div>
            {income.reference && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Reference</span>
                <span className="text-sm font-medium text-gray-800">{income.reference}</span>
              </div>
            )}
            {income.description && (
              <div className="flex items-center justify-between py-2 border-b border-gray-50">
                <span className="text-xs text-gray-400 font-medium">Description</span>
                <span className="text-sm font-medium text-gray-800">{income.description}</span>
              </div>
            )}
          </div>

          {income.items?.length > 0 && (
            <div className="border-t border-gray-100 pt-4 mt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-gray-700">Items</h4>
                <span className="text-xs text-gray-400">{income.items.length} items</span>
              </div>
              <div className="space-y-2">
                {income.items.map((item: any, index: number) => (
                  <div key={index} className="flex items-center justify-between py-2 border-b border-gray-50">
                    <div>
                      <p className="text-sm font-medium text-gray-800">{item.description}</p>
                      <p className="text-xs text-gray-400">{item.quantity} × {formatCurrency(item.unitPrice)}</p>
                    </div>
                    <p className="text-sm font-semibold text-green-600">{formatCurrency(item.amount)}</p>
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
            {canEdit && (
              <button
                onClick={() => onEdit?.(income)}
                disabled={submitting || !!exporting}
                className="flex-1 min-w-[110px] px-4 py-2.5 border border-[#014582] text-[#014582] rounded-lg text-sm font-semibold hover:bg-[#014582]/5 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Edit className="w-4 h-4" />
                Edit
              </button>
            )}
            {income.status === 'Draft' && (
              <>
                <button
                  onClick={() => onPost(income.id)}
                  disabled={submitting || !!exporting}
                  className="flex-1 min-w-[110px] px-4 py-2.5 bg-green-500 text-white rounded-lg text-sm font-semibold hover:bg-green-600 transition-all disabled:opacity-50"
                >
                  Post Income
                </button>
                <button
                  onClick={() => onDelete(income.id)}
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
export function IncomePage() {
  return (
    <Suspense fallback={null}>
      <IncomePageInner />
    </Suspense>
  );
}

export default IncomePage;
