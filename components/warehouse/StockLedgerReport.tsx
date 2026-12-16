'use client';

import React, { forwardRef } from 'react';
import type { PdfBranding } from '@/lib/pdf-branding';

export type StockLedgerLine = {
  date: string;
  productId?: string;
  productName: string;
  sku?: string;
  warehouse?: string;
  reference?: string;
  particulars: string;
  voucherType?: string;
  documentHref?: string;
  partyName?: string;
  type: 'stock_in' | 'stock_out' | string;
  qtyIn: number;
  qtyOut: number;
  balance: number | null;
  uom?: string;
  unitCost?: number;
  stockValue?: number | null;
  valueChange?: number | null;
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
  padding: '5px 6px',
  fontSize: 7.5,
  letterSpacing: '0.03em',
  textTransform: 'uppercase',
  borderBottom: '1.5px solid #94a3b8',
  color: '#334155',
  fontWeight: 700,
  background: '#f1f5f9',
  whiteSpace: 'nowrap',
};

const td: React.CSSProperties = {
  padding: '4px 6px',
  fontSize: 8.5,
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

function bal(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function money(n: number | null | undefined) {
  if (n == null || Number.isNaN(n) || !n) return '—';
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function dateLabel(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
          width: '297mm',
          minHeight: '210mm',
          background: '#ffffff',
          color: '#1f2937',
          fontFamily: 'Helvetica, Arial, sans-serif',
          padding: '10mm',
          boxSizing: 'border-box',
          margin: '0 auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Company logo" style={{ width: 52, height: 52, objectFit: 'contain' }} />
            ) : null}
            <div>
              {companyName ? (
                <div style={{ fontSize: 15, fontWeight: 800, color: accent }}>{companyName}</div>
              ) : null}
              {companyAddress ? (
                <div style={{ fontSize: 8, color: '#64748b', marginTop: 2, maxWidth: 280, lineHeight: 1.35 }}>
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
            <div style={{ fontSize: 9, color: '#64748b', marginTop: 4 }}>Period: {data.periodLabel}</div>
            {data.locationLabel ? (
              <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>
                Warehouse: {data.locationLabel}
              </div>
            ) : null}
            {singleProduct ? (
              <div style={{ fontSize: 9, color: '#334155', marginTop: 4, fontWeight: 600 }}>
                {data.productName}
                {data.productSku ? ` (${data.productSku})` : ''}
              </div>
            ) : null}
          </div>
        </div>

        <div style={{ marginTop: 12, marginBottom: 10, height: 2, background: accent, borderRadius: 1 }} />

        <div style={{ display: 'flex', gap: 18, marginBottom: 10, fontSize: 9 }}>
          <div>
            <span style={{ color: '#64748b' }}>In Qty: </span>
            <strong>{qty(data.totalIn)}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Out Qty: </span>
            <strong>{qty(data.totalOut)}</strong>
          </div>
          {singleProduct && data.openingBalance != null ? (
            <div>
              <span style={{ color: '#64748b' }}>Opening: </span>
              <strong>{bal(data.openingBalance)}</strong>
            </div>
          ) : null}
          {singleProduct && data.closingBalance != null ? (
            <div>
              <span style={{ color: '#64748b' }}>Closing: </span>
              <strong>{bal(data.closingBalance)}</strong>
            </div>
          ) : null}
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={th}>Date</th>
              <th style={th}>Item</th>
              <th style={th}>Item Name</th>
              <th style={th}>Warehouse</th>
              <th style={th}>Voucher Type</th>
              <th style={th}>Voucher #</th>
              <th style={{ ...th, ...right }}>In Qty</th>
              <th style={{ ...th, ...right }}>Out Qty</th>
              <th style={{ ...th, ...right }}>Balance Qty</th>
              <th style={{ ...th, ...right }}>Valuation Rate</th>
              <th style={{ ...th, ...right }}>Balance Value</th>
            </tr>
          </thead>
          <tbody>
            {singleProduct && data.openingBalance != null ? (
              <tr>
                <td style={td} />
                <td style={td} />
                <td style={{ ...td, fontWeight: 700 }} colSpan={4}>
                  Opening Balance
                </td>
                <td style={{ ...td, ...right }}>—</td>
                <td style={{ ...td, ...right }}>—</td>
                <td style={{ ...td, ...right, fontWeight: 700 }}>{bal(data.openingBalance)}</td>
                <td style={{ ...td, ...right }}>—</td>
                <td style={{ ...td, ...right }}>—</td>
              </tr>
            ) : null}
            {data.lines.map((line, idx) => (
              <tr key={`${line.date}-${line.reference}-${idx}`}>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{dateLabel(line.date)}</td>
                <td style={{ ...td, fontFamily: 'monospace', fontSize: 8 }}>{line.sku || '—'}</td>
                <td style={td}>{line.productName}</td>
                <td style={td}>{line.warehouse || data.locationLabel || '—'}</td>
                <td style={td}>{line.voucherType || '—'}</td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{line.reference || '—'}</td>
                <td style={{ ...td, ...right, color: line.qtyIn ? '#047857' : '#94a3b8' }}>
                  {qty(line.qtyIn)}
                </td>
                <td style={{ ...td, ...right, color: line.qtyOut ? '#b91c1c' : '#94a3b8' }}>
                  {line.qtyOut ? qty(line.qtyOut) : '—'}
                </td>
                <td style={{ ...td, ...right, fontWeight: 600 }}>{bal(line.balance)}</td>
                <td style={{ ...td, ...right }}>{money(line.unitCost)}</td>
                <td style={{ ...td, ...right }}>{money(line.stockValue)}</td>
              </tr>
            ))}
            {!data.lines.length ? (
              <tr>
                <td style={{ ...td, textAlign: 'center', color: '#94a3b8', padding: 18 }} colSpan={11}>
                  No stock ledger entries for this period.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>

        {branding?.footerText ? (
          <div
            style={{
              marginTop: 20,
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
