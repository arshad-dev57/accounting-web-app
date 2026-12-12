import { ensurePdfReportSettings } from './pdf-report-settings';
import { requestPurchasePrintSettings } from './purchase-print-settings';
import { requestSalesPrintLayout } from './sales-print-settings';
import { ensureQuotationSettings } from './quotation-settings';

export async function syncPrintSettingsAfterSignIn(): Promise<void> {
  const signal = AbortSignal.timeout(5000);
  await Promise.allSettled([
    ensurePdfReportSettings({ force: true, signal }),
    requestPurchasePrintSettings(undefined, signal),
    requestSalesPrintLayout(undefined, signal),
    ensureQuotationSettings({ force: true, signal }),
  ]);
}
