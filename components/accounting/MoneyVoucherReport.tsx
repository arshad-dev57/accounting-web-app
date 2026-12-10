'use client';

import React, { forwardRef } from 'react';
import type { PdfBranding } from '@/lib/pdf-branding';

export type MoneyVoucherKind = 'income' | 'expense';

export type MoneyVoucherLine = {
  description: string;
  quantity?: number;
  unitPrice?: number;
  amount: number;
};

export type MoneyVoucherData = {
  kind: MoneyVoucherKind;
  number: string;
  date: string;
  status?: string;
  typeLabel: string;
  partyLabel?: string;
  partyName?: string;
  accountLabel?: string;
  accountCodeName?: string;
  paymentMethod?: string;
  bankAccountName?: string;
  reference?: string;
  description?: string;
  departmentName?: string;
  costCenterName?: string;
  currencySymbol?: string;
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  totalAmount: number;
  items?: MoneyVoucherLine[];
};

type Props = {
  data: MoneyVoucherData;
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

export const MoneyVoucherReport = forwardRef<HTMLDivElement, Props>(
  function MoneyVoucherReport({ data, branding }, ref) {
    const accent = branding?.accentColor || '#014582';
    const isIncome = data.kind === 'income';
    const title = isIncome ? 'Income Receipt' : 'Expense Payment';
    const partyHeading = isIncome ? 'Received From' : 'Paid To';
    const symbol = data.currencySymbol || 'Rs.';
    const companyName =
      branding?.showCompanyName !== false
        ? branding?.companyName?.trim() || 'Company'
        : '';
    const companyAddress =
      branding?.showAddress !== false ? branding?.companyAddress?.trim() || '' : '';
    const logo = branding?.showLogo !== false ? branding?.logoDataUrl : undefined;
    const items = Array.isArray(data.items) ? data.items : [];

    const metaRows: Array<[string, string]> = [
      ['Voucher No.', data.number || '—'],
      ['Date', dateLabel(data.date)],
      ['Type', data.typeLabel || '—'],
      ['Status', data.status || '—'],
      ['Payment Method', data.paymentMethod || '—'],
    ];
    if (data.bankAccountName) metaRows.push(['Bank Account', data.bankAccountName]);
    if (data.reference) metaRows.push(['Reference', data.reference]);
    if (data.accountCodeName) metaRows.push([data.accountLabel || 'Account', data.accountCodeName]);
    if (data.departmentName) metaRows.push(['Department', data.departmentName]);
    if (data.costCenterName) metaRows.push(['Cost Center', data.costCenterName]);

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
              {title}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>{data.number}</div>
            <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>{dateLabel(data.date)}</div>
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
            marginBottom: 14,
            height: 2,
            background: accent,
            borderRadius: 1,
          }}
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 1fr',
            gap: 16,
            marginBottom: 16,
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 6,
            }}
          >
            <div
              style={{
                fontSize: 8,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#64748b',
                fontWeight: 700,
              }}
            >
              {partyHeading}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>
              {data.partyName?.trim() || '—'}
            </div>
            {data.description ? (
              <div style={{ fontSize: 9, color: '#475569', marginTop: 8, lineHeight: 1.4 }}>
                {data.description}
              </div>
            ) : null}
          </div>

          <div
            style={{
              padding: '10px 12px',
              background: isIncome ? '#ecfdf5' : '#fef2f2',
              border: `1px solid ${isIncome ? '#a7f3d0' : '#fecaca'}`,
              borderRadius: 6,
              textAlign: 'right',
            }}
          >
            <div
              style={{
                fontSize: 8,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#64748b',
                fontWeight: 700,
              }}
            >
              Amount
            </div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                marginTop: 4,
                color: isIncome ? '#047857' : '#b91c1c',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {money(data.totalAmount, symbol)}
            </div>
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
          <tbody>
            {metaRows.map(([label, value]) => (
              <tr key={label}>
                <td
                  style={{
                    ...td,
                    width: '32%',
                    color: '#64748b',
                    fontWeight: 600,
                    background: '#f8fafc',
                  }}
                >
                  {label}
                </td>
                <td style={td}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {items.length > 0 ? (
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
            <thead>
              <tr>
                <th style={th}>Particulars</th>
                <th style={{ ...th, ...right }}>Qty</th>
                <th style={{ ...th, ...right }}>Rate</th>
                <th style={{ ...th, ...right }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={`${item.description}-${idx}`}>
                  <td style={td}>{item.description || '—'}</td>
                  <td style={{ ...td, ...right }}>{item.quantity ?? '—'}</td>
                  <td style={{ ...td, ...right }}>
                    {item.unitPrice != null ? money(item.unitPrice, symbol) : '—'}
                  </td>
                  <td style={{ ...td, ...right, fontWeight: 600 }}>{money(item.amount, symbol)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <table style={{ width: 240, borderCollapse: 'collapse' }}>
            <tbody>
              {data.subtotal != null ? (
                <tr>
                  <td style={{ ...td, borderBottom: 'none', color: '#64748b' }}>Subtotal</td>
                  <td style={{ ...td, ...right, borderBottom: 'none' }}>{money(data.subtotal, symbol)}</td>
                </tr>
              ) : null}
              {data.taxAmount ? (
                <tr>
                  <td style={{ ...td, borderBottom: 'none', color: '#64748b' }}>
                    Tax{data.taxRate ? ` (${data.taxRate}%)` : ''}
                  </td>
                  <td style={{ ...td, ...right, borderBottom: 'none' }}>{money(data.taxAmount, symbol)}</td>
                </tr>
              ) : null}
              <tr>
                <td
                  style={{
                    ...td,
                    borderBottom: 'none',
                    fontWeight: 800,
                    borderTop: '1.5px solid #94a3b8',
                    paddingTop: 8,
                  }}
                >
                  Total
                </td>
                <td
                  style={{
                    ...td,
                    ...right,
                    borderBottom: 'none',
                    fontWeight: 800,
                    borderTop: '1.5px solid #94a3b8',
                    paddingTop: 8,
                    color: accent,
                  }}
                >
                  {money(data.totalAmount, symbol)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {branding?.showSignature ? (
          <div style={{ marginTop: 48, display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ textAlign: 'center', minWidth: 150 }}>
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

/** Shared print helper for A4 branded vouchers */
export async function printMoneyVoucher(reportEl: HTMLElement, title: string) {
  const win = window.open('', '_blank', 'width=900,height=1200');
  if (!win) throw new Error('Pop-up blocked. Allow pop-ups to print.');
  win.document.open();
  win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  @page { size: A4; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  img { max-width: 100%; }
  table { page-break-inside: auto; }
  tr { page-break-inside: avoid; page-break-after: auto; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
</style>
</head>
<body>${reportEl.outerHTML}</body>
</html>`);
  win.document.close();
  win.focus();
  const triggerPrint = () => {
    try {
      win.print();
    } catch {
      /* ignore */
    }
  };
  const imgs = Array.from(win.document.images || []);
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 400);
  } else {
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) return resolve();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            setTimeout(() => resolve(), 1500);
          })
      )
    );
    setTimeout(triggerPrint, 200);
  }
}

export async function downloadMoneyVoucherPdf(data: MoneyVoucherData) {
  const { createBrandedReport } = await import('@/lib/pdf-branding');
  const autoTable = (await import('jspdf-autotable')).default;
  const isIncome = data.kind === 'income';
  const title = isIncome ? 'Income Receipt' : 'Expense Payment';
  const symbol = data.currencySymbol || 'Rs.';
  const fmt = (n: number) =>
    `${symbol} ${Number(n || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const { doc, margin, startY, accentHex, finalize } = await createBrandedReport({
    reportTitle: title,
  });

  let y = startY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(data.number || title, margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Date: ${dateLabel(data.date)}   ·   ${data.typeLabel || ''}   ·   ${data.status || ''}`, margin, y);
  y += 4;
  const party = data.partyName?.trim() || '—';
  doc.text(`${isIncome ? 'Received From' : 'Paid To'}: ${party}`, margin, y);
  y += 4;
  if (data.description) {
    const lines = doc.splitTextToSize(data.description, doc.internal.pageSize.getWidth() - margin * 2);
    doc.text(lines, margin, y);
    y += lines.length * 3.5 + 1;
  }
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.text(`Amount: ${fmt(data.totalAmount)}`, margin, y);
  y += 6;

  const metaBody: string[][] = [
    ['Payment Method', data.paymentMethod || '—'],
    ['Account', data.accountCodeName || '—'],
  ];
  if (data.bankAccountName) metaBody.push(['Bank Account', data.bankAccountName]);
  if (data.reference) metaBody.push(['Reference', data.reference]);
  if (data.departmentName) metaBody.push(['Department', data.departmentName]);
  if (data.costCenterName) metaBody.push(['Cost Center', data.costCenterName]);

  autoTable(doc, {
    startY: y,
    head: [['Field', 'Details']],
    body: metaBody,
    theme: 'grid',
    headStyles: { fillColor: accentHex, textColor: '#ffffff', fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 45, fontStyle: 'bold' } },
    margin: { left: margin, right: margin },
  });

  let nextY = ((doc as any).lastAutoTable?.finalY || y) + 6;
  const items = Array.isArray(data.items) ? data.items : [];
  if (items.length) {
    autoTable(doc, {
      startY: nextY,
      head: [['Particulars', 'Qty', 'Rate', 'Amount']],
      body: items.map((item) => [
        item.description || '—',
        item.quantity != null ? String(item.quantity) : '—',
        item.unitPrice != null ? fmt(item.unitPrice) : '—',
        fmt(item.amount),
      ]),
      theme: 'grid',
      headStyles: { fillColor: accentHex, textColor: '#ffffff', fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 2 },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
      margin: { left: margin, right: margin },
    });
    nextY = ((doc as any).lastAutoTable?.finalY || nextY) + 4;
  }

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(`Total: ${fmt(data.totalAmount)}`, doc.internal.pageSize.getWidth() - margin, nextY + 4, {
    align: 'right',
  });

  const safeNo = String(data.number || data.kind).replace(/\s+/g, '_');
  finalize({
    signatureY: nextY + 10,
    filename: `${isIncome ? 'income_receipt' : 'expense_payment'}_${safeNo}_${Date.now()}.pdf`,
  });
}
