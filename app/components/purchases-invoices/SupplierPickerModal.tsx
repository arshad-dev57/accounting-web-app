'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  Phone,
  Search,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';

export interface PickerSupplier {
  id: string;
  name: string;
  companyName?: string | null;
  code?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  paymentTerms?: string | null;
  gstNumber?: string | null;
  taxId?: string | null;
  status?: string | null;
  currencyId?: string | null;
  currency?: { id: string; code: string; name: string; symbol: string } | null;
}

interface SupplierPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (supplier: PickerSupplier) => void;
  selectedId?: string | null;
}

const PAGE_SIZE = 10;

export default function SupplierPickerModal({
  open,
  onClose,
  onSelect,
  selectedId,
}: SupplierPickerModalProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [suppliers, setSuppliers] = useState<PickerSupplier[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  }, [open]);

  const fetchSuppliers = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        status: 'active',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);

      const res = await apiClient.get(`/api/warehouse/supplier?${params.toString()}`);
      const body = res.data || {};
      const rows: PickerSupplier[] = Array.isArray(body) ? body : body.data || [];
      const pagination = body.pagination || {};
      setSuppliers(rows);
      setTotal(pagination.total ?? rows.length);
      setPages(pagination.pages || 1);
    } catch (err) {
      console.error('Supplier picker fetch failed', err);
      setSuppliers([]);
      setTotal(0);
      setPages(1);
    } finally {
      setLoading(false);
    }
  }, [open, page, debouncedSearch]);

  useEffect(() => {
    void fetchSuppliers();
  }, [fetchSuppliers]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 md:p-4">
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
        <div className="flex items-start justify-between px-4 md:px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#014582]" />
              Select supplier
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Search by name, company, phone, email or tax number
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="px-4 md:px-6 py-3 border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search suppliers…"
              className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#014582]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-16 text-center">
              <Loader2 className="w-7 h-7 mx-auto animate-spin text-[#014582]" />
              <p className="text-sm text-gray-500 mt-2">Loading suppliers…</p>
            </div>
          ) : suppliers.length === 0 ? (
            <div className="py-16 text-center text-gray-400">
              <Building2 className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              <p className="text-sm font-medium text-gray-500">No suppliers found</p>
              <p className="text-xs mt-1">Try a different search</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-50">
              {suppliers.map((supplier) => {
                const isSelected = supplier.id === selectedId;
                const location = [supplier.city, supplier.country].filter(Boolean).join(', ');
                const tax = supplier.gstNumber || supplier.taxId;
                return (
                  <li
                    key={supplier.id}
                    onClick={() => {
                      onSelect(supplier);
                      onClose();
                    }}
                    className={`px-4 md:px-6 py-3 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#014582]/10' : 'hover:bg-[#014582]/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 text-sm truncate">
                          {supplier.name}
                          {supplier.code ? (
                            <span className="ml-2 text-[10px] font-mono text-gray-400">
                              {supplier.code}
                            </span>
                          ) : null}
                        </p>
                        {supplier.companyName ? (
                          <p className="text-xs text-gray-500 truncate">{supplier.companyName}</p>
                        ) : null}
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-gray-500">
                          {supplier.phone ? (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {supplier.phone}
                            </span>
                          ) : null}
                          {supplier.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3" /> {supplier.email}
                            </span>
                          ) : null}
                          {location ? <span>{location}</span> : null}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0 text-[11px] text-gray-500">
                        {supplier.paymentTerms ? (
                          <p className="font-semibold text-gray-700">{supplier.paymentTerms}</p>
                        ) : null}
                        {tax ? <p>Tax: {tax}</p> : null}
                        {supplier.currency?.code ? <p>{supplier.currency.code}</p> : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-gray-100 px-4 md:px-6 py-3 flex items-center justify-between gap-3 bg-gray-50">
          <p className="text-[10px] md:text-xs text-gray-500">
            Page {page} of {Math.max(pages, 1)} · {total} suppliers
          </p>
          <div className="flex gap-1">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= pages || loading}
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              className="p-1.5 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
