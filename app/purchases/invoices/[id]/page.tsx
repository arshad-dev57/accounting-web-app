'use client';

export const dynamic = 'force-dynamic';

import { useParams } from 'next/navigation';
import PurchaseInvoiceDocument from '../../../components/purchases-invoices/PurchaseInvoiceDocument';

export default function PurchaseInvoiceDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');
  return <PurchaseInvoiceDocument key={id} invoiceId={id} />;
}
