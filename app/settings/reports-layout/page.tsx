'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useEffect, useMemo, useState } from 'react';
import dynamicImport from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FileText, Loader2 } from 'lucide-react';

const TAB_FALLBACK = (
  <div className="flex min-h-[240px] items-center justify-center gap-2 text-sm text-gray-500">
    <Loader2 className="h-4 w-4 animate-spin" />
    Loading layout settings…
  </div>
);

const PdfReportSettings = dynamicImport(() => import('../pdf-reports/PdfReportSettings'), {
  ssr: false,
  loading: () => TAB_FALLBACK,
});
const SalesLayoutSettings = dynamicImport(() => import('../sales-layout/SalesLayoutSettings'), {
  ssr: false,
  loading: () => TAB_FALLBACK,
});
const PurchaseLayoutSettings = dynamicImport(() => import('../purchase-layout/PurchaseLayoutSettings'), {
  ssr: false,
  loading: () => TAB_FALLBACK,
});
const FinancialLayoutSettings = dynamicImport(() => import('../balance-sheet-layout/FinancialLayoutSettings'), {
  ssr: false,
  loading: () => TAB_FALLBACK,
});
const QuotationDesignSettings = dynamicImport(() => import('../quotation-design/QuotationDesignSettings'), {
  ssr: false,
  loading: () => TAB_FALLBACK,
});

export const REPORT_LAYOUT_TABS = [
  { id: 'pdf', label: 'PDF Reports', description: 'Letterhead, logo, FBR and general PDF branding' },
  { id: 'sales', label: 'Sales Layout', description: 'Sales order, delivery, invoice and return prints' },
  { id: 'purchase', label: 'Purchase Layout', description: 'Purchase order, GRN and purchase invoice prints' },
  { id: 'financial', label: 'Financial Reports', description: 'Balance sheet, P&L, cash flow and receivables' },
  { id: 'quotation', label: 'Quotation Design', description: 'Quotation letterhead and print details' },
] as const;

export type ReportLayoutTabId = (typeof REPORT_LAYOUT_TABS)[number]['id'];

function normalizeTab(value: string | null | undefined): ReportLayoutTabId {
  const match = REPORT_LAYOUT_TABS.find((tab) => tab.id === value);
  return match?.id || 'pdf';
}

function ReportsLayoutContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<ReportLayoutTabId>(() => normalizeTab(searchParams.get('tab')));

  useEffect(() => {
    setTab(normalizeTab(searchParams.get('tab')));
  }, [searchParams]);

  const active = useMemo(
    () => REPORT_LAYOUT_TABS.find((item) => item.id === tab) || REPORT_LAYOUT_TABS[0],
    [tab]
  );

  const selectTab = (next: ReportLayoutTabId) => {
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <FileText className="h-6 w-6 text-[#014582]" />
          Reports Layout
        </h1>
        <p className="text-sm text-gray-600">
          Select a report page from the top bar, then configure its print and PDF design. {active.description}.
        </p>
      </header>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white p-2">
        <div className="flex min-w-max gap-1" role="tablist" aria-label="Report layout pages">
          {REPORT_LAYOUT_TABS.map((item) => {
            const selected = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectTab(item.id)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-[#014582] text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel" aria-label={active.label}>
        {tab === 'pdf' && <PdfReportSettings />}
        {tab === 'sales' && <SalesLayoutSettings />}
        {tab === 'purchase' && <PurchaseLayoutSettings />}
        {tab === 'financial' && <FinancialLayoutSettings />}
        {tab === 'quotation' && <QuotationDesignSettings />}
      </div>
    </div>
  );
}

export default function ReportsLayoutPage() {
  return (
    <Suspense fallback={TAB_FALLBACK}>
      <ReportsLayoutContent />
    </Suspense>
  );
}
