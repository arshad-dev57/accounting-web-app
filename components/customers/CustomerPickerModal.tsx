'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  Phone,
  Search,
  User,
  X,
} from 'lucide-react';
import { customerService, type Customer } from '@/api/customer/route';

const PAGE_SIZE = 20;

function customerId(customer: Customer) {
  return String(customer.id || customer._id || '');
}

export function CustomerPickerModal({
  isOpen,
  onClose,
  onSelect,
  selectedId,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (customer: Customer) => void;
  selectedId?: string;
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const appliedSearchRef = useRef('');

  const loadCustomers = useCallback(async (nextPage: number, search: string) => {
    setLoading(true);
    setError('');
    try {
      const response = await customerService.getCustomers({
        page: nextPage,
        limit: PAGE_SIZE,
        search: search.trim() || undefined,
        status: 'Active',
        sortBy: 'name',
        sortOrder: 'asc',
      });
      const list = Array.isArray(response.data) ? response.data : [];
      const pagination = response.pagination;
      setCustomers(list);
      setPage(pagination?.page || nextPage);
      setPages(pagination?.pages || 1);
      setTotal(pagination?.total ?? list.length);
      setHasNext(Boolean(pagination?.hasNext));
      setHasPrev(Boolean(pagination?.hasPrev));
    } catch (err: any) {
      setError(err?.message || 'Failed to load customers');
      setCustomers([]);
      setTotal(0);
      setPages(1);
      setHasNext(false);
      setHasPrev(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSearchTerm('');
    setDebouncedSearch('');
    setCustomers([]);
    setError('');
    setPage(1);
    setPages(1);
    setTotal(0);
    setHasNext(false);
    setHasPrev(false);
    appliedSearchRef.current = '';
    const timer = window.setTimeout(() => searchRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      const nextSearch = searchTerm.trim();
      if (nextSearch === appliedSearchRef.current) return;
      appliedSearchRef.current = nextSearch;
      setDebouncedSearch(nextSearch);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchTerm, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    loadCustomers(page, debouncedSearch);
  }, [isOpen, page, debouncedSearch, loadCustomers]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  const modal = (
    <div
      className="fixed inset-0 z-[190] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-shrink-0 items-center justify-between border-b border-gray-100 bg-gray-50 px-6 py-4">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-[#014582]" />
            <h3 className="font-bold text-gray-800">Select Customer</h3>
            {total > 0 && (
              <span className="text-xs font-normal text-gray-400">({total})</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 transition-all hover:bg-gray-200"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        <div className="flex-shrink-0 px-4 pb-2 pt-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              ref={searchRef}
              type="text"
              placeholder="Search by name, email or phone..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-10 text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-[#014582]"
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            ) : loading ? (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#014582]" />
            ) : null}
          </div>
          {error && (
            <p className="mt-1 flex items-center gap-1 text-xs text-red-500">
              <AlertCircle className="h-3 w-3" /> {error}
            </p>
          )}
        </div>

        <div className="min-h-[240px] flex-1 overflow-y-auto px-2 pb-2">
          {loading && customers.length === 0 ? (
            <div className="py-10 text-center text-gray-400">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#014582]" />
              <p className="mt-2 text-sm">Loading customers...</p>
            </div>
          ) : customers.length === 0 ? (
            <div className="py-10 text-center text-gray-400">
              <User className="mx-auto mb-2 h-10 w-10 text-gray-200" />
              <p className="text-sm">No customers found</p>
            </div>
          ) : (
            <div className={`mt-1 space-y-1 ${loading ? 'opacity-60' : ''}`}>
              {customers.map((customer, index) => {
                const id = customerId(customer) || `customer-${index}`;
                const isSelected = Boolean(selectedId && selectedId === customerId(customer));
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onSelect(customer);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
                      isSelected
                        ? 'border-[#014582]/30 bg-[#014582]/5'
                        : 'border-transparent hover:border-blue-100 hover:bg-blue-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#014582]/10">
                        <span className="text-sm font-bold text-[#014582]">
                          {customer.name?.charAt(0)?.toUpperCase() || 'C'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-800">{customer.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                          {customer.phone && (
                            <span className="flex items-center gap-1 text-xs text-gray-400">
                              <Phone className="h-3 w-3" /> {customer.phone}
                            </span>
                          )}
                          {customer.email && (
                            <span className="flex items-center gap-1 text-xs text-gray-400">
                              <Mail className="h-3 w-3" /> {customer.email}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {customer.customerNumber && (
                      <span className="ml-3 flex-shrink-0 font-mono text-[11px] text-gray-400">
                        {customer.customerNumber}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center justify-between border-t border-gray-100 px-4 py-3">
          <p className="text-xs text-gray-500">
            {total === 0 ? '0 customers' : `Showing ${from}–${to} of ${total}`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={!hasPrev || loading}
              className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="rounded-lg bg-[#014582]/10 px-3 py-1 text-xs font-semibold text-[#014582]">
              {page} / {Math.max(pages, 1)}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => current + 1)}
              disabled={!hasNext || loading}
              className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
