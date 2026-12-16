'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DEFAULT_PRODUCT_PAGE_SIZE,
  PRODUCT_BULK_PAGE_SIZE_OPTIONS,
} from '@/lib/product-pagination';

export function ReportPagination({
  page,
  pageSize,
  total,
  noun,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  if (total <= 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(page, 1), pages);
  const start = (current - 1) * pageSize + 1;
  const end = Math.min(current * pageSize, total);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white rounded-xl shadow-sm border border-gray-100 p-3 md:p-4">
      <p className="text-[10px] md:text-sm text-gray-500 text-center sm:text-left">
        Showing {start} – {end} of {total} {noun}
      </p>
      <div className="flex items-center gap-2 flex-wrap justify-center">
        <div className="flex gap-1 md:gap-2">
          <button
            type="button"
            onClick={() => onPageChange(current - 1)}
            disabled={current <= 1}
            className="p-1.5 md:p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5 md:w-4 md:h-4" />
          </button>
          <span className="px-2 md:px-4 py-1 md:py-2 bg-[#014582]/10 text-[#014582] font-semibold rounded-lg text-xs md:text-sm">
            {current} / {pages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(current + 1)}
            disabled={current >= pages}
            className="p-1.5 md:p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
          </button>
        </div>
        <div className="flex items-center gap-1 border-l border-gray-200 pl-2 ml-1">
          <span className="text-[10px] md:text-xs text-gray-400 font-medium mr-0.5">Load</span>
          {PRODUCT_BULK_PAGE_SIZE_OPTIONS.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => onPageSizeChange(size)}
              title={`Show ${size} ${noun} per page`}
              className={`px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                pageSize === size
                  ? 'bg-[#014582] text-white border-[#014582]'
                  : 'border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {size}
            </button>
          ))}
          {pageSize !== DEFAULT_PRODUCT_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => onPageSizeChange(DEFAULT_PRODUCT_PAGE_SIZE)}
              className="px-2 py-1.5 text-[10px] font-bold text-[#014582] hover:underline"
              title="Back to 20 per page"
            >
              20
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
