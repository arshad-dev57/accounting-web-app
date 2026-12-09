'use client';

import React, { forwardRef } from 'react';
import type { PdfBranding } from '../../lib/pdf-branding';
import {
  dateLabel,
  money,
  periodText,
  addressText,
  type CustomerAccountData,
} from '../../lib/customer-account';

type Props = {
  data: CustomerAccountData;
  branding: PdfBranding | null;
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

export const CustomerAccountReport = forwardRef<HTMLDivElement, Props>(
  function CustomerAccountReport({ data, branding }, ref) {
    const accent = branding?.accentColor || '#014582';
    const currency = data.company.currencySymbol || data.company.currencyCode || 'Rs.';
    const summary = data.summary;
    const paymentsOnly = Math.max(
      Number(summary.totalReceived || 0) - Number(summary.totalCredits || 0),
      0
    );
    const companyName =
      branding?.showCompanyName !== false
        ? branding?.companyName?.trim() || data.company.name || 'Company'
        : data.company.name || '';
    const companyAddress =
      branding?.showAddress !== false
        ? branding?.companyAddress?.trim() || data.company.address || ''
        : data.company.address || '';
    const companyPhone =
      branding?.showAddress !== false ? data.company.phone || '' : '';
    const logo = branding?.showLogo !== false ? branding?.logoDataUrl : undefined;
    const customerAddress =
      addressText(data.customer.billingAddress) || addressText(data.customer.address);

    const summaryCards: Array<[string, number, boolean?]> = [
      ['Opening Balance', summary.openingBalance],
      ['Invoices (Debit)', summary.totalInvoiced],
      ['Payments Received', paymentsOnly],
      ['Credit Notes', summary.totalCredits],
      ['Closing Balance', summary.closingBalance, true],
      ['Outstanding', summary.totalOutstanding, true],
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
              {companyPhone ? (
                <div style={{ fontSize: 8.5, color: '#64748b' }}>Tel: {companyPhone}</div>
              ) : null}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: accent }}>CUSTOMER LEDGER</div>
            <div style={{ fontSize: 9, color: '#475569', marginTop: 2 }}>Account Statement</div>
            <div style={{ fontSize: 9, color: '#475569', marginTop: 4 }}>
              Period: {periodText(data.period)}
            </div>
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
              Customer
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, marginTop: 2 }}>{data.customer.name}</div>
            <div style={{ fontSize: 8.5, color: '#475569', lineHeight: 1.55, marginTop: 2 }}>
              {data.customer.customerNumber ? <div>Account #: {data.customer.customerNumber}</div> : null}
              {data.customer.phone ? <div>Phone: {data.customer.phone}</div> : null}
              {data.customer.email ? <div>Email: {data.customer.email}</div> : null}
              {customerAddress ? <div>Address: {customerAddress}</div> : null}
              {data.customer.taxId ? <div>Tax ID: {data.customer.taxId}</div> : null}
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 8, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
              Account Terms
            </div>
            <div style={{ fontSize: 8.5, color: '#475569', lineHeight: 1.55, marginTop: 2 }}>
              <div>Status: {data.customer.status || 'Active'}</div>
              <div>Credit Terms: {data.customer.creditTerms || 'Net 30'}</div>
              <div>Credit Limit: {money(data.customer.creditLimit, currency)}</div>
              <div>Salesperson: {data.customer.salesperson?.name || 'Unassigned'}</div>
              <div>Territory: {data.customer.territory || '—'}</div>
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

        {/* Ledger table — core of a proper party ledger */}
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
          Account Ledger
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
          <thead>
            <tr>
              <th style={{ ...th, width: '12%' }}>Date</th>
              <th style={{ ...th, width: '16%' }}>Document #</th>
              <th style={{ ...th, width: '12%' }}>Type</th>
              <th style={{ ...th, width: '28%' }}>Particulars</th>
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
              <td style={{ ...td, ...right, fontWeight: 800 }}>
                {money(summary.openingBalance, currency)}
              </td>
            </tr>
            {data.ledger.length === 0 ? (
              <tr>
                <td style={{ ...td, textAlign: 'center', color: '#94a3b8' }} colSpan={7}>
                  No ledger movement in this period
                </td>
              </tr>
            ) : (
              data.ledger.map((line, index) => (
                <tr key={`${line.documentNumber}-${index}`}>
                  <td style={td}>{dateLabel(line.date)}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{line.documentNumber}</td>
                  <td style={td}>{line.documentType}</td>
                  <td style={td}>{line.description || line.documentType}</td>
                  <td style={{ ...td, ...right }}>
                    {line.debit ? money(line.debit, currency) : '—'}
                  </td>
                  <td style={{ ...td, ...right }}>
                    {line.credit ? money(line.credit, currency) : '—'}
                  </td>
                  <td style={{ ...td, ...right, fontWeight: 700 }}>
                    {money(line.runningBalance, currency)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr style={{ background: '#f1f5f9' }}>
              <td style={{ ...td, fontWeight: 800, borderTop: '1.5px solid #94a3b8' }} colSpan={4}>
                Closing Balance / Period Totals
              </td>
              <td
                style={{
                  ...td,
                  ...right,
                  fontWeight: 800,
                  borderTop: '1.5px solid #94a3b8',
                }}
              >
                {money(summary.totalInvoiced, currency)}
              </td>
              <td
                style={{
                  ...td,
                  ...right,
                  fontWeight: 800,
                  borderTop: '1.5px solid #94a3b8',
                }}
              >
                {money(summary.totalReceived, currency)}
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
                {money(summary.closingBalance, currency)}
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
          <strong style={{ color: '#0f172a' }}>Balance due (Receivable): </strong>
          {money(summary.closingBalance, currency)}
          {summary.overdueAmount > 0 ? (
            <span>
              {' '}
              · Overdue: {money(summary.overdueAmount, currency)} ({summary.overdueInvoices} invoice
              {summary.overdueInvoices === 1 ? '' : 's'})
            </span>
          ) : null}
          <div style={{ marginTop: 2, color: '#94a3b8', fontSize: 7.5 }}>
            Debit = sales invoices · Credit = payments received + credit notes. Positive closing
            balance means amount receivable from customer.
          </div>
        </div>

        {data.customer.notes ? (
          <div style={{ marginBottom: 14 }}>
            <div
              style={{
                fontSize: 8,
                fontWeight: 800,
                textTransform: 'uppercase',
                color: accent,
                marginBottom: 3,
              }}
            >
              Notes
            </div>
            <div style={{ fontSize: 8.5, color: '#475569', whiteSpace: 'pre-line' }}>
              {data.customer.notes}
            </div>
          </div>
        ) : null}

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
          This ledger is generated from posted sales invoices, customer payments and credit notes
          for the selected period.
        </div>
      </div>
    );
  }
);
