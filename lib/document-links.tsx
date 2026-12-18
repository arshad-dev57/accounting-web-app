'use client';

import Link from 'next/link';

export function partyDocumentHref(
  side: 'customer' | 'supplier',
  documentType: string,
  documentNumber?: string | null
) {
  const number = String(documentNumber || '').trim();
  if (!number || number === '—' || number === '-') return null;
  const type = documentType.trim().toLowerCase();
  let path = '';
  if (type.includes('credit')) {
    path = side === 'customer' ? '/accounting/credit-notes' : '/purchases/credit-notes';
  } else if (type.includes('return')) {
    path = side === 'customer' ? '/sales/returns' : '/purchases/returns';
  } else if (type.includes('deliver')) {
    path = '/sales/deliveries';
  } else if (type.includes('receiv') || type === 'grn') {
    path = '/purchases/goodsRecieving';
  } else if (type.includes('invoice')) {
    path = side === 'customer' ? '/sales/invoices' : '/purchases/invoices';
  } else if (type.includes('payment') || type.includes('receipt')) {
    path = side === 'customer' ? '/sales/sales-payment' : '/purchases/payments';
  } else if (type.includes('order')) {
    path = side === 'customer' ? '/sales/orders' : '/purchases/purchaseorder';
  } else if (type.includes('expense')) {
    path = '/accounting/expenses';
  } else if (type.includes('income')) {
    path = '/accounting/income';
  }
  if (!path) return null;
  return `${path}?search=${encodeURIComponent(number)}`;
}

export function DocumentNumberLink({
  side,
  documentType,
  documentNumber,
  className = '',
}: {
  side: 'customer' | 'supplier';
  documentType: string;
  documentNumber?: string | null;
  className?: string;
}) {
  const label = String(documentNumber || '').trim();
  const href = partyDocumentHref(side, documentType, label);
  if (!href) return <span className={className}>{label || '—'}</span>;
  return (
    <Link href={href} className={`${className} hover:underline`} title={`Open ${label}`}>
      {label}
    </Link>
  );
}
