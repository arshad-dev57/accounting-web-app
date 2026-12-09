'use client';

import React, { forwardRef } from 'react';
import type { PdfBranding } from '../../lib/pdf-branding';

type LedgerRow = {
  date?: string;
  documentNumber?: string;
  documentType?: string;
  direction?: string;
  localAmount?: number;
  localBalance?: number;
  description?: string;
  currencySymbol?: string | null;
};

type Props = {
  branding: PdfBranding | null;
  supplier: any;
  ledger: LedgerRow[];
  totals: {
    localBalance?: number;
    unappliedCredit?: number;
  };
  totalInvoiced: number;
  totalPaid: number;
  totalReturned: number;
  totalCredits: number;
  currencySymbol?: string;
};

const th: React.CSSProperties = {
  textAlign: 'left',
  padding: '6px 7px',
  fontSize: 8,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  borderBottom: '1.5px solid #94a3b8',
  color: '#334155',
  fontWeight: 700,
  background: '#f1f5f9',
};

const td: React.CSSProperties = {
  padding: '5px 7px',
  fontSize: 9,
  borderBottom: '1px solid #e2e8f0',
  color: '#1f2937',
  verticalAlign: 'top',
};

const right: React.CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums' };

function money(n: number, symbol = 'Rs.') {
  return `${symbol} ${Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function dateLabel(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function supplierAddress(supplier: any): string {
  if (!supplier) return '';
  if (typeof supplier.address === 'string' && supplier.address.trim()) return supplier.address.trim();
  return [supplier.street, supplier.city, supplier.state, supplier.postalCode, supplier.country]
    .filter(Boolean)
    .join(', ');
}

function particulars(row: LedgerRow): string {
  if (row.description) return row.description;
  const doc = row.documentNumber || '';
  switch (row.documentType) {
    case 'Purchase Invoice':
      return `Purchase Invoice #${doc}`;
    case 'Payment':
      return `Payment Made #${doc}`;
    case 'Purchase Return':
      return `Purchase Return #${doc}`;
    case 'Credit Note':
      return `Supplier Credit Note #${doc}`;
    default:
      return row.documentType || '—';
  }
}

export const SupplierApLedgerReport = forwardRef<HTMLDivElement, Props>(
  function SupplierApLedgerReport(
    {
      branding,
      supplier,
      ledger,
      totals,
      totalInvoiced,
      totalPaid,
      totalReturned,
      totalCredits,
      currencySymbol,
    },
    ref
  ) {
    const accent = branding?.accentColor || '#014582';
    const currency =
      currencySymbol ||
      supplier?.currency?.symbol ||
      supplier?.currencySymbol ||
      'Rs.';
    const companyName =
      branding?.showCompanyName !== false
        ? branding?.companyName?.trim() || 'Company'
        : '';
    const companyAddress =
      branding?.showAddress !== false ? branding?.companyAddress?.trim() || '' : '';
    const logo = branding?.showLogo !== false ? branding?.logoDataUrl : undefined;
    const closing = Number(totals.localBalance || 0);
    const totalCreditsSide = totalPaid + totalReturned + totalCredits;
    const address = supplierAddress(supplier);

    const summaryCards: Array<[string, number, boolean?]> = [
      ['Purchases (Debit)', totalInvoiced],
      ['Payments Made', totalPaid],
      ['Returns', totalReturned],
      ['Credit Notes', totalCredits],
      ['Remaining AP', closing, true],
      ['Unapplied Credit', Number(totals.unappliedCredit || 0)],
    ];

    return (
      <div
        ref={ref}
        style={{
          width: '210mm',
          minHeight: '297mm',
          background: '#ffffff',
          color: '#1f2937',
          fontFamily: 'Helvetica, Arial, sans-serif',
          padding: '12mm',
          boxSizing: 'border-box',
          margin: '0 auto',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt="Company logo"
                style={{ width: 58, height: 58, objectFit: 'contain' }}
              />
            ) : null}
            <div>
              {companyName ? (
                <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>{companyName}</div>
              ) : null}
              {companyAddress ? (
                <div style={{ fontSize: 8.5, color: '#64748b', whiteSpace: 'pre-line', maxWidth: 280 }}>
                  {companyAddress}
                </div>
              ) : null}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: accent }}>SUPPLIER LEDGER</div>
            <div style={{ fontSize: 9, color: '#475569', marginTop: 2 }}>
              Accounts Payable Statement
            </div>
            <div style={{ fontSize: 9, color: '#475569', marginTop: 4 }}>Period: All time</div>
            <div style={{ fontSize: 8, color: '#94a3b8', marginTop: 2 }}>
              Generated: {new Date().toLocaleString('en-GB')}
            </div>
          </div>
        </div>

        <div style={{ height: 2, background: accent, margin: '10px 0 12px' }} />

        {/* Party info */}
        <div
          style={{
            display: 'flex',
            gap: 16,
            marginBottom: 12,
            border: '1px solid #e2e8f0',
            borderRadius: 4,
            padding: '10px 12px',
            background: '#f8fafc',
          }}
        >
          <div style={{ flex: 1.5 }}>
            <div style={{ fontSize: 8, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
              Supplier
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, marginTop: 2 }}>
              {supplier?.name || supplier?.companyName || '—'}
            </div>
            <div style={{ fontSize: 8.5, color: '#475569', lineHeight: 1.55, marginTop: 2 }}>
              {supplier?.code ? <div>Code: {supplier.code}</div> : null}
              {supplier?.contactPerson ? <div>Contact: {supplier.contactPerson}</div> : null}
              {supplier?.phone ? <div>Phone: {supplier.phone}</div> : null}
              {supplier?.email ? <div>Email: {supplier.email}</div> : null}
              {address ? <div>Address: {address}</div> : null}
              {supplier?.taxNumber || supplier?.taxId || supplier?.gstNumber ? (
                <div>NTN / Tax: {supplier.taxNumber || supplier.taxId || supplier.gstNumber}</div>
              ) : null}
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 8, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
              Account Terms
            </div>
            <div style={{ fontSize: 8.5, color: '#475569', lineHeight: 1.55, marginTop: 2 }}>
              <div>Status: {supplier?.status || 'Active'}</div>
              <div>Payment Terms: {supplier?.paymentTerms || 'Net 30'}</div>
              <div>Currency: {supplier?.currency?.code || supplier?.currencyCode || 'PKR'}</div>
              <div>Remaining AP: {money(closing, currency)}</div>
              <div>Unapplied Credit: {money(Number(totals.unappliedCredit || 0), currency)}</div>
            </div>
          </div>
        </div>

        {/* Summary strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 1fr)',
            gap: 6,
            marginBottom: 14,
          }}
        >
          {summaryCards.map(([label, value, emphasize]) => (
            <div
              key={String(label)}
              style={{
                border: emphasize ? `1.5px solid ${accent}` : '1px solid #e2e8f0',
                borderRadius: 4,
                padding: '7px 8px',
                background: emphasize ? '#eff6ff' : '#ffffff',
              }}
            >
              <div style={{ fontSize: 7, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
                {label}
              </div>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  marginTop: 3,
                  color: emphasize ? accent : '#0f172a',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {money(Number(value), currency)}
              </div>
            </div>
          ))}
        </div>

        {/* Ledger table */}
        <div
          style={{
            fontSize: 9,
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: accent,
            borderBottom: `1.5px solid ${accent}`,
            paddingBottom: 4,
            marginBottom: 0,
          }}
        >
          Accounts Payable Ledger
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
          <thead>
            <tr>
              <th style={{ ...th, width: '12%' }}>Date</th>
              <th style={{ ...th, width: '16%' }}>Document #</th>
              <th style={{ ...th, width: '14%' }}>Type</th>
              <th style={{ ...th, width: '26%' }}>Particulars</th>
              <th style={{ ...th, ...right, width: '11%' }}>Debit</th>
              <th style={{ ...th, ...right, width: '11%' }}>Credit</th>
              <th style={{ ...th, ...right, width: '12%' }}>Balance</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ background: '#f8fafc' }}>
              <td style={td} colSpan={4}>
                <strong>Opening Balance</strong>
              </td>
              <td style={{ ...td, ...right }}>—</td>
              <td style={{ ...td, ...right }}>—</td>
              <td style={{ ...td, ...right, fontWeight: 800 }}>{money(0, currency)}</td>
            </tr>
            {ledger.length === 0 ? (
              <tr>
                <td style={{ ...td, textAlign: 'center', color: '#94a3b8' }} colSpan={7}>
                  No ledger records for this supplier
                </td>
              </tr>
            ) : (
              ledger.map((row, index) => {
                const isDebit = row.direction === 'debit';
                const amt = Number(row.localAmount || 0);
                return (
                  <tr key={`${row.documentNumber}-${index}`}>
                    <td style={td}>{dateLabel(row.date)}</td>
                    <td style={{ ...td, fontWeight: 700 }}>{row.documentNumber || '—'}</td>
                    <td style={td}>{row.documentType || '—'}</td>
                    <td style={td}>{particulars(row)}</td>
                    <td style={{ ...td, ...right }}>{isDebit ? money(amt, currency) : '—'}</td>
                    <td style={{ ...td, ...right }}>{!isDebit ? money(amt, currency) : '—'}</td>
                    <td style={{ ...td, ...right, fontWeight: 700 }}>
                      {money(Number(row.localBalance || 0), currency)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr style={{ background: '#f1f5f9' }}>
              <td style={{ ...td, fontWeight: 800, borderTop: '1.5px solid #94a3b8' }} colSpan={4}>
                Closing Remaining AP / Period Totals
              </td>
              <td
                style={{
                  ...td,
                  ...right,
                  fontWeight: 800,
                  borderTop: '1.5px solid #94a3b8',
                }}
              >
                {money(totalInvoiced, currency)}
              </td>
              <td
                style={{
                  ...td,
                  ...right,
                  fontWeight: 800,
                  borderTop: '1.5px solid #94a3b8',
                }}
              >
                {money(totalCreditsSide, currency)}
              </td>
              <td
                style={{
                  ...td,
                  ...right,
                  fontWeight: 800,
                  color: accent,
                  borderTop: '1.5px solid #94a3b8',
                }}
              >
                {money(closing, currency)}
              </td>
            </tr>
          </tfoot>
        </table>

        <div
          style={{
            border: '1px solid #e2e8f0',
            borderRadius: 4,
            padding: '8px 10px',
            background: '#f8fafc',
            marginBottom: 18,
            fontSize: 8.5,
            color: '#475569',
            lineHeight: 1.5,
          }}
        >
          <strong style={{ color: '#0f172a' }}>Amount payable: </strong>
          {money(closing, currency)}
          <div style={{ marginTop: 2, color: '#94a3b8', fontSize: 7.5 }}>
            Debit = purchase invoices · Credit = payments made + purchase returns + credit notes.
            Positive closing balance means amount payable to supplier.
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 28 }}>
          <div style={{ fontSize: 8, color: '#94a3b8', maxWidth: 320 }}>
            {branding?.footerText || 'Confidential — For account reconciliation use'}
          </div>
          <div style={{ textAlign: 'center', minWidth: 180 }}>
            {branding?.showSignature !== false && branding?.signatureDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={branding.signatureDataUrl}
                alt="Signature"
                style={{ height: 38, objectFit: 'contain', marginBottom: 2 }}
              />
            ) : (
              <div style={{ height: 38 }} />
            )}
            <div
              style={{
                borderTop: '1px solid #94a3b8',
                paddingTop: 4,
                fontSize: 8.5,
                color: '#475569',
              }}
            >
              {branding?.signatureLabel || 'Authorized Signature'}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 14, fontSize: 7.5, color: '#94a3b8', textAlign: 'center' }}>
          This ledger is generated from posted purchase invoices, payments, returns and supplier
          credit notes.
        </div>
      </div>
    );
  }
);
