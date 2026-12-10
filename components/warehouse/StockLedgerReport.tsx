'use client';

import React, { forwardRef } from 'react';
import type { PdfBranding } from '@/lib/pdf-branding';

export type StockLedgerLine = {
  date: string;
  productName: string;
  sku?: string;
  reference?: string;
  particulars: string;
  type: 'stock_in' | 'stock_out' | string;
  qtyIn: number;
  qtyOut: number;
  balance: number | null;
  uom?: string;
};

export type StockLedgerReportData = {
  productName?: string;
  productSku?: string;
  unitName?: string;
  locationLabel?: string;
  periodLabel: string;
  openingBalance: number | null;
  closingBalance: number | null;
  totalIn: number;
  totalOut: number;
  lines: StockLedgerLine[];
};

type Props = {
  data: StockLedgerReportData;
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

function qty(n: number) {
  if (!n) return '—';
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function bal(n: number | null) {
  if (n == null || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function dateLabel(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const StockLedgerReport = forwardRef<HTMLDivElement, Props>(
  function StockLedgerReport({ data, branding }, ref) {
    const accent = branding?.accentColor || '#014582';
    const companyName =
      branding?.showCompanyName !== false
        ? branding?.companyName?.trim() || 'Company'
        : '';
    const companyAddress =
      branding?.showAddress !== false ? branding?.companyAddress?.trim() || '' : '';
    const logo = branding?.showLogo !== false ? branding?.logoDataUrl : undefined;
    const singleProduct = Boolean(data.productName);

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
                <div style={{ fontSize: 9, color: '#64748b', marginTop: 2, maxWidth: 260, lineHeight: 1.35 }}>
                  {companyAddress}
                </div>
              ) : null}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: accent,
              }}
            >
              Stock Ledger
            </div>
            <div style={{ fontSize: 9, color: '#64748b', marginTop: 4 }}>
              Period: {data.periodLabel}
            </div>
            {data.locationLabel ? (
              <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>
                Warehouse: {data.locationLabel}
              </div>
            ) : null}
            <div style={{ fontSize: 8, color: '#94a3b8', marginTop: 6 }}>
              Generated{' '}
              {new Date().toLocaleString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            marginBottom: 12,
            height: 2,
            background: accent,
            borderRadius: 1,
          }}
        />

        {singleProduct ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 16,
              marginBottom: 12,
              padding: '10px 12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
            }}
          >
            <div>
              <div style={{ fontSize: 8, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', fontWeight: 700 }}>
                Product
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{data.productName}</div>
              <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>
                {[data.productSku ? `SKU ${data.productSku}` : '', data.unitName ? `Unit: ${data.unitName}` : '']
                  .filter(Boolean)
                  .join('  ·  ')}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 18, textAlign: 'right' }}>
              {[
                ['Opening', data.openingBalance],
                ['Stock In', data.totalIn],
                ['Stock Out', data.totalOut],
                ['Closing', data.closingBalance],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <div style={{ fontSize: 8, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', fontWeight: 700 }}>
                    {label}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                    {bal(value as number | null)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              gap: 18,
              marginBottom: 12,
              padding: '10px 12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
            }}
          >
            {[
              ['Movements', data.lines.length],
              ['Stock In', data.totalIn],
              ['Stock Out', data.totalOut],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <div style={{ fontSize: 8, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', fontWeight: 700 }}>
                  {label}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {typeof value === 'number' ? bal(value) : value}
                </div>
              </div>
            ))}
          </div>
        )}

        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={th}>Date</th>
              {!singleProduct ? <th style={th}>Product</th> : null}
              <th style={th}>Reference</th>
              <th style={th}>Particulars</th>
              <th style={{ ...th, ...right }}>In</th>
              <th style={{ ...th, ...right }}>Out</th>
              {singleProduct ? <th style={{ ...th, ...right }}>Balance</th> : null}
            </tr>
          </thead>
          <tbody>
            {singleProduct && data.openingBalance != null ? (
              <tr>
                <td style={td} />
                <td style={td} />
                <td style={{ ...td, fontWeight: 700 }}>Opening Balance</td>
                <td style={{ ...td, ...right }}>—</td>
                <td style={{ ...td, ...right }}>—</td>
                <td style={{ ...td, ...right, fontWeight: 700 }}>{bal(data.openingBalance)}</td>
              </tr>
            ) : null}
            {data.lines.map((line, idx) => (
              <tr key={`${line.date}-${line.reference}-${idx}`}>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{dateLabel(line.date)}</td>
                {!singleProduct ? (
                  <td style={td}>
                    <div style={{ fontWeight: 600 }}>{line.productName}</div>
                    {line.sku ? (
                      <div style={{ fontSize: 8, color: '#94a3b8', fontFamily: 'monospace' }}>{line.sku}</div>
                    ) : null}
                  </td>
                ) : null}
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{line.reference || '—'}</td>
                <td style={td}>{line.particulars}</td>
                <td style={{ ...td, ...right, color: line.qtyIn ? '#047857' : '#94a3b8' }}>
                  {qty(line.qtyIn)}
                </td>
                <td style={{ ...td, ...right, color: line.qtyOut ? '#b91c1c' : '#94a3b8' }}>
                  {qty(line.qtyOut)}
                </td>
                {singleProduct ? (
                  <td style={{ ...td, ...right, fontWeight: 600 }}>{bal(line.balance)}</td>
                ) : null}
              </tr>
            ))}
            {!data.lines.length ? (
              <tr>
                <td
                  style={{ ...td, textAlign: 'center', color: '#94a3b8', padding: 18 }}
                  colSpan={singleProduct ? 6 : 6}
                >
                  No stock movements found for this period.
                </td>
              </tr>
            ) : null}
          </tbody>
          {data.lines.length ? (
            <tfoot>
              <tr>
                <td
                  style={{ ...td, borderBottom: 'none', fontWeight: 700, background: '#f8fafc' }}
                  colSpan={singleProduct ? 3 : 4}
                >
                  Period Totals
                </td>
                <td style={{ ...td, ...right, borderBottom: 'none', fontWeight: 700, background: '#f8fafc', color: '#047857' }}>
                  {qty(data.totalIn)}
                </td>
                <td style={{ ...td, ...right, borderBottom: 'none', fontWeight: 700, background: '#f8fafc', color: '#b91c1c' }}>
                  {qty(data.totalOut)}
                </td>
                {singleProduct ? (
                  <td style={{ ...td, ...right, borderBottom: 'none', fontWeight: 700, background: '#f8fafc' }}>
                    {bal(data.closingBalance)}
                  </td>
                ) : null}
              </tr>
            </tfoot>
          ) : null}
        </table>

        {branding?.showSignature ? (
          <div style={{ marginTop: 36, display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ textAlign: 'center', minWidth: 140 }}>
              {branding.signatureDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={branding.signatureDataUrl}
                  alt="Signature"
                  style={{ height: 36, objectFit: 'contain', margin: '0 auto 4px' }}
                />
              ) : (
                <div style={{ borderTop: '1px solid #94a3b8', marginTop: 28 }} />
              )}
              <div style={{ fontSize: 8, color: '#64748b' }}>
                {branding.signatureLabel || 'Authorized Signature'}
              </div>
            </div>
          </div>
        ) : null}

        {branding?.footerText ? (
          <div
            style={{
              marginTop: 28,
              paddingTop: 8,
              borderTop: '1px solid #e2e8f0',
              fontSize: 8,
              color: '#94a3b8',
            }}
          >
            {branding.footerText}
          </div>
        ) : null}
      </div>
    );
  }
);
