'use client';

export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { Scale } from 'lucide-react';
import DirectStockingPanel from '@/components/warehouse/DirectStockingPanel';
import { useLocation } from '@/lib/location-context';

/**
 * Stock Reconciliation — set actual physical quantities (stock count / adjustment).
 * Companion to Stock Entry (Material Receipt / Material Issue).
 */
export default function StockReconciliationPage() {
  const { locations, locationIdForApi } = useLocation();

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <Link href="/warehouse/workspace" className="text-sm font-medium text-[#014582] hover:underline">
            Stock
          </Link>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <Scale className="size-6 text-[#014582]" aria-hidden />
            Stock Reconciliation
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Adjust on-hand quantities to match physical stock count. For receipts and issues, use{' '}
            <Link href="/warehouse/stock-movement" className="font-medium text-[#014582] hover:underline">
              Stock Entry
            </Link>
            .
          </p>
        </div>
      </header>

      <DirectStockingPanel
        locations={locations.map((l) => ({ id: l.id, name: l.name }))}
        preferredLocationId={locationIdForApi || undefined}
      />
    </div>
  );
}

export { StockReconciliationPage };
