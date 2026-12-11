'use client';

export const dynamic = 'force-dynamic';

import { useSearchParams } from 'next/navigation';
import PurchaseInvoiceDocument from '../../../components/purchases-invoices/PurchaseInvoiceDocument';
import type { InvoiceSourceType } from '../../../components/purchases-invoices/invoice-shared';

export default function NewPurchaseInvoicePage() {
  const searchParams = useSearchParams();
  const requested = searchParams?.get('source');
  const initialSource: InvoiceSourceType =
    requested === 'manual' || requested === 'po' || requested === 'grn' ? requested : 'grn';

  return <PurchaseInvoiceDocument key={initialSource} initialSource={initialSource} />;
}
