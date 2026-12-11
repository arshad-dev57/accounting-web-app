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
  const initialSource: InvoiceSourceType =
    requested === 'manual' || requested === 'po' || requested === 'grn' ? requested : 'grn';

  return <PurchaseInvoiceDocument key={initialSource} initialSource={initialSource} />;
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
