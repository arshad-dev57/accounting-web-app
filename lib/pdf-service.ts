// lib/pdf-service.ts - Reusable PDF Service for Frontend

import {
  generatePDF,
  savePDF,
  generatePDFBlob,
  generatePDFAsync,
  generatePDFBlobAsync,
  savePDFAsync,
  PDFGeneratorData,
} from './pdf-generator';
import type { SalesDocumentKind } from './pdf-sales-document';
import type { PurchaseDocument } from './pdf-purchase-document';

/**
 * PDF Service - Provides reusable methods for PDF generation and download
 * Can be used across all Next.js pages
 */

export class PDFService {
  /**
   * Get company info from localStorage
   * @returns Company information object
   */
  private static getCompanyInfo(): any {
    try {
      const userProfile = JSON.parse(localStorage.getItem('userProfile') || '{}');
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const source = userProfile?.organizationName ? userProfile : user;
      const businessDetails = source?.businessDetails || {};
      return {
        name: source?.organizationName || 'Your Company Name',
        address: source?.address || '',
        phone: source?.contactNo || source?.phone || '',
        email: source?.email || '',
        logo: businessDetails.logo || ''
      };
    } catch (error) {
      console.error('Failed to get company info:', error);
      return {
        name: 'Your Company Name',
        address: '',
        phone: '',
        email: '',
        logo: ''
      };
    }
  }

  /**
   * Generate and download PDF (applies PDF report branding)
   */
  static async downloadPDF(data: PDFGeneratorData, filename?: string): Promise<void> {
    try {
      await savePDFAsync(data, filename);
    } catch (error) {
      console.error('Failed to download PDF:', error);
      throw new Error('Failed to generate PDF');
    }
  }

  /**
   * Generate PDF as blob (applies PDF report branding)
   */
  static async generatePDFBlob(data: PDFGeneratorData): Promise<Blob> {
    try {
      return await generatePDFBlobAsync(data);
    } catch (error) {
      console.error('Failed to generate PDF blob:', error);
      throw new Error('Failed to generate PDF blob');
    }
  }

  /**
   * Generate PDF as jsPDF document (applies PDF report branding)
   */
  static async generatePDFDocument(data: PDFGeneratorData): Promise<any> {
    try {
      return await generatePDFAsync(data);
    } catch (error) {
      console.error('Failed to generate PDF document:', error);
      throw new Error('Failed to generate PDF document');
    }
  }

  /** Sync fallback without branding reload (when branding already on data). */
  static downloadPDFSync(data: PDFGeneratorData, filename?: string): void {
    savePDF(data, filename);
  }

  static generatePDFBlobSync(data: PDFGeneratorData): Blob {
    return generatePDFBlob(data);
  }

  static generatePDFDocumentSync(data: PDFGeneratorData): any {
    return generatePDF(data);
  }

  private static async purchaseDocumentPdf(document: PurchaseDocument, companyInfo?: any) {
    const { generatePurchaseDocumentPdf } = await import('./pdf-purchase-document');
    return generatePurchaseDocumentPdf(document, companyInfo || this.getCompanyInfo());
  }

  static async downloadPurchaseDocumentPDF(document: PurchaseDocument, companyInfo?: any, filename?: string) {
    const { purchasePdfFilename } = await import('./pdf-purchase-document');
    const pdf = await this.purchaseDocumentPdf(document, companyInfo);
    pdf.save(filename || purchasePdfFilename(document));
  }

  static async generatePurchaseDocumentPDFBlob(document: PurchaseDocument, companyInfo?: any) {
    const pdf = await this.purchaseDocumentPdf(document, companyInfo);
    return pdf.output('blob');
  }

  static async printPurchaseDocumentPDF(
    document: PurchaseDocument | (() => Promise<PurchaseDocument>),
    companyInfo?: any
  ) {
    await this.printPdfFrom(async () => {
      const data = typeof document === 'function' ? await document() : document;
      return this.generatePurchaseDocumentPDFBlob(data, companyInfo);
    });
  }

  static async printManufacturingPdf(spec: import('./pdf-manufacturing-document').MfgPrintSpec) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) throw new Error('Pop-up blocked. Allow pop-ups to print.');
    try {
      const { generateManufacturingPdf } = await import('./pdf-manufacturing-document');
      const pdf = await generateManufacturingPdf(spec, this.getCompanyInfo());
      await this.printPdfBlob(pdf.output('blob'), printWindow);
    } catch (error) {
      printWindow.close();
      throw error;
    }
  }

  static async printPdfFrom(loadBlob: () => Promise<Blob>) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) throw new Error('Pop-up blocked. Allow pop-ups to print.');
    try {
      await this.printPdfBlob(await loadBlob(), printWindow);
    } catch (error) {
      printWindow.close();
      throw error;
    }
  }

  static async downloadPurchaseOrderPDF(orderData: any, companyInfo?: any, filename?: string): Promise<void> {
    await this.downloadPurchaseDocumentPDF({ kind: 'order', data: orderData }, companyInfo, filename);
  }

  private static async selectedSalesDocumentPdf(kind: SalesDocumentKind, data: any, company: any) {
    const { resolveSalesPrintLayout } = await import('./sales-print-settings');
    const selected = await resolveSalesPrintLayout();
    const layout = selected || (await this.getSelectedInvoiceLayout() === 'sales_tax' || kind === 'return'
      ? 'sales_tax' : null);
    if (!layout) return null;
    const { generateSalesDocumentPdf } = await import('./pdf-sales-document');
    return { layout, pdf: await generateSalesDocumentPdf(kind, data, layout, company) };
  }

  static async exportSalesReturnPDF(loadReturn: () => Promise<import('../app/api/salesretuns/route').ReturnModel>, print = false) {
    const loadPdf = async () => {
      const data = await loadReturn();
      const result = await this.selectedSalesDocumentPdf('return', data, this.getCompanyInfo());
      if (!result) throw new Error('Could not generate Sales Return PDF');
      return { ...result, number: data.returnNumber };
    };
    if (print) {
      await this.printPdfFrom(async () => (await loadPdf()).pdf.output('blob'));
    } else {
      const { pdf, number } = await loadPdf();
      pdf.save(`Sales_Return_${number}.pdf`);
    }
  }

  static async downloadSalesOrderPDF(orderData: any, companyInfo?: any, filename?: string): Promise<void> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const number = orderData.orderNumber || 'order';
    const selected = await this.selectedSalesDocumentPdf('order', orderData, finalCompanyInfo);
    if (selected) {
      selected.pdf.save(filename || `Sales_Order_${number}.pdf`);
      return;
    }
    const { createSalesOrderPDFData } = require('./pdf-generator');
    const pdfData = createSalesOrderPDFData(orderData, finalCompanyInfo);
    await this.downloadPDF(pdfData, filename || `Sales_Order_${number}.pdf`);
  }

  static async generateSalesOrderPDFBlob(orderData: any, companyInfo?: any): Promise<Blob> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const selected = await this.selectedSalesDocumentPdf('order', orderData, finalCompanyInfo);
    if (selected) return selected.pdf.output('blob');
    const { createSalesOrderPDFData } = require('./pdf-generator');
    const pdfData = createSalesOrderPDFData(orderData, finalCompanyInfo);
    return this.generatePDFBlob(pdfData);
  }

  static async downloadDeliveryPDF(deliveryData: any, companyInfo?: any, filename?: string): Promise<void> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const number = deliveryData.deliveryNumber || 'delivery';
    const selected = await this.selectedSalesDocumentPdf('delivery', deliveryData, finalCompanyInfo);
    if (selected) {
      selected.pdf.save(filename || `Delivery_Note_${number}.pdf`);
      return;
    }
    // Fallback classic: reuse sales-order style mapping for delivery payload
    const { createSalesOrderPDFData } = require('./pdf-generator');
    const pdfData = createSalesOrderPDFData(
      {
        ...deliveryData,
        orderNumber: deliveryData.deliveryNumber,
        orderDate: deliveryData.deliveryDate,
        items: (deliveryData.items || []).map((item: any) => ({
          ...item,
          quantity: item.deliveredQuantity ?? item.quantity,
          unitPrice: item.unitPrice || 0,
          lineTotal: item.lineTotal || 0,
        })),
      },
      finalCompanyInfo
    );
    pdfData.metadata.documentType = 'Delivery Note';
    await this.downloadPDF(pdfData, filename || `Delivery_Note_${number}.pdf`);
  }

  static async generateDeliveryPDFBlob(deliveryData: any, companyInfo?: any): Promise<Blob> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const selected = await this.selectedSalesDocumentPdf('delivery', deliveryData, finalCompanyInfo);
    if (selected) return selected.pdf.output('blob');
    const { createSalesOrderPDFData } = require('./pdf-generator');
    const pdfData = createSalesOrderPDFData(
      {
        ...deliveryData,
        orderNumber: deliveryData.deliveryNumber,
        orderDate: deliveryData.deliveryDate,
        items: (deliveryData.items || []).map((item: any) => ({
          ...item,
          quantity: item.deliveredQuantity ?? item.quantity,
          unitPrice: item.unitPrice || 0,
          lineTotal: item.lineTotal || 0,
        })),
      },
      finalCompanyInfo
    );
    pdfData.metadata.documentType = 'Delivery Note';
    return this.generatePDFBlob(pdfData);
  }

  static async printDeliveryPDF(deliveryData: any, companyInfo?: any): Promise<void> {
    await this.printPdfFrom(() => this.generateDeliveryPDFBlob(deliveryData, companyInfo));
  }

  /** Open a PDF blob in a new tab and trigger print. */
  static async printPdfBlob(blob: Blob, printWindow?: Window): Promise<void> {
    const url = URL.createObjectURL(blob);
    const win = printWindow || window.open(url, '_blank');
    if (!win) {
      URL.revokeObjectURL(url);
      throw new Error('Pop-up blocked. Allow pop-ups to print.');
    }
    if (printWindow) printWindow.location.href = url;
    const cleanup = () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    };
    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      try {
        win.focus();
        win.print();
      } catch (e) {
        console.error('Print failed:', e);
      }
    };
    win.addEventListener?.('load', () => setTimeout(triggerPrint, 250));
    setTimeout(triggerPrint, 800);
    setTimeout(cleanup, 60_000);
  }

  static async printSalesOrderPDF(orderData: any, companyInfo?: any): Promise<void> {
    await this.printPdfFrom(() => this.generateSalesOrderPDFBlob(orderData, companyInfo));
  }

  static async printGoodsReceivingPDF(grnData: any, companyInfo?: any): Promise<void> {
    await this.printPurchaseDocumentPDF({ kind: 'receipt', data: grnData }, companyInfo);
  }

  static async printPurchaseOrderPDF(orderData: any, companyInfo?: any): Promise<void> {
    await this.printPurchaseDocumentPDF({ kind: 'order', data: orderData }, companyInfo);
  }

  static async downloadInvoicePDF(invoiceData: any, companyInfo?: any, filename?: string): Promise<void> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const number = invoiceData.invoiceNumber || 'invoice';
    const isSales = Boolean(invoiceData.customerName || invoiceData.customerId);

    if (isSales) {
      const selected = await this.selectedSalesDocumentPdf('invoice', invoiceData, finalCompanyInfo);
      if (selected) {
        const prefix = selected.layout === 'sales_tax' ? 'Sales_Tax_Invoice' : 'Sales_Invoice';
        selected.pdf.save(filename || `${prefix}_${number}.pdf`);
        return;
      }
    }

    const { createInvoicePDFData } = require('./pdf-generator');
    const pdfData = createInvoicePDFData(invoiceData, finalCompanyInfo);
    await this.downloadPDF(
      pdfData,
      filename || `${isSales ? 'Sales' : 'Purchase'}_Invoice_${number}.pdf`
    );
  }

  static async downloadQuotationPDF(quotationData: any, companyInfo?: any, filename?: string): Promise<void> {
    const { downloadQuotationLetterPDF } = require('./pdf-quotation-letter');
    const number = quotationData.quotationNumber || 'quotation';
    await downloadQuotationLetterPDF(
      quotationData,
      filename || `Quotation_${number}.pdf`
    );
  }

  static async printQuotationPDF(quotationData: any): Promise<void> {
    const { printQuotationLetterPDF } = require('./pdf-quotation-letter');
    await printQuotationLetterPDF(quotationData);
  }

  static async generateQuotationPDFBlob(quotationData: any): Promise<Blob> {
    const { generateQuotationLetterPDFBlob } = require('./pdf-quotation-letter');
    return generateQuotationLetterPDFBlob(quotationData);
  }

  static async downloadGoodsReceivingPDF(grnData: any, companyInfo?: any, filename?: string): Promise<void> {
    await this.downloadPurchaseDocumentPDF({ kind: 'receipt', data: grnData }, companyInfo, filename);
  }

  static async generatePurchaseOrderPDFBlob(orderData: any, companyInfo?: any): Promise<Blob> {
    return this.generatePurchaseDocumentPDFBlob({ kind: 'order', data: orderData }, companyInfo);
  }

  static async generateInvoicePDFBlob(invoiceData: any, companyInfo?: any): Promise<Blob> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const isSales = Boolean(invoiceData.customerName || invoiceData.customerId);

    if (isSales) {
      const selected = await this.selectedSalesDocumentPdf('invoice', invoiceData, finalCompanyInfo);
      if (selected) return selected.pdf.output('blob');
    }

    const { createInvoicePDFData } = require('./pdf-generator');
    const pdfData = createInvoicePDFData(invoiceData, finalCompanyInfo);
    return this.generatePDFBlob(pdfData);
  }

  /** Open invoice PDF in a new tab and trigger the browser print dialog. */
  static async printInvoicePDF(invoiceData: any, companyInfo?: any): Promise<void> {
    await this.printPdfFrom(() => this.generateInvoicePDFBlob(invoiceData, companyInfo));
  }

  /** Layout chosen in Settings → PDF Reports (classic / modern / minimal / sales_tax). */
  private static async getSelectedInvoiceLayout(): Promise<string> {
    try {
      const { ensurePdfReportSettings, loadPdfReportSettingsLocal } = require('./pdf-report-settings');
      try {
        const synced = await ensurePdfReportSettings();
        return String(synced?.layout || 'classic');
      } catch {
        const local = loadPdfReportSettingsLocal();
        return String(local?.layout || 'classic');
      }
    } catch {
      return 'classic';
    }
  }

  static async generateGoodsReceivingPDFBlob(grnData: any, companyInfo?: any): Promise<Blob> {
    return this.generatePurchaseDocumentPDFBlob({ kind: 'receipt', data: grnData }, companyInfo);
  }

  static async blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
}

export default PDFService;
