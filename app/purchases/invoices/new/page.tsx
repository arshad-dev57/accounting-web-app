'use client';

export const dynamic = 'force-dynamic';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import PurchaseInvoiceDocument from '../../../components/purchases-invoices/PurchaseInvoiceDocument';
import type { InvoiceSourceType } from '../../../components/purchases-invoices/invoice-shared';

function NewPurchaseInvoiceInner() {
  const searchParams = useSearchParams();
  const requested = searchParams?.get('source');
  const poId = searchParams?.get('poId') || undefined;
  const poSearch = searchParams?.get('po') || poId || undefined;
  const grnId = searchParams?.get('grnId') || undefined;
  const grnSearch = searchParams?.get('grn') || grnId || undefined;
  const initialSource: InvoiceSourceType =
    requested === 'manual' || requested === 'po' || requested === 'grn'
      ? requested
      : poId || poSearch
        ? 'po'
        : grnId || grnSearch
          ? 'grn'
          : 'grn';

  return (
    <PurchaseInvoiceDocument
      key={`${initialSource}:${poId || poSearch || ''}:${grnId || grnSearch || ''}`}
      initialSource={initialSource}
      initialPoId={poId}
      initialPoSearch={poSearch}
      initialGrnId={grnId}
      initialGrnSearch={grnSearch}
    />
  );
}

export default function NewPurchaseInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#014582]" />
        </div>
      }
    >
      <NewPurchaseInvoiceInner />
    </Suspense>
  );
}
