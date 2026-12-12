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
    const printWindow = window.open('', '_blank');
    if (!printWindow) throw new Error('Pop-up blocked. Allow pop-ups to print.');
    try {
      const data = typeof document === 'function' ? await document() : document;
      const blob = await this.generatePurchaseDocumentPDFBlob(data, companyInfo);
      await this.printPdfBlob(blob, printWindow);
    } catch (error) {
      printWindow.close();
      throw error;
    }
  }

  static async downloadPurchaseOrderPDF(orderData: any, companyInfo?: any, filename?: string): Promise<void> {
    await this.downloadPurchaseDocumentPDF({ kind: 'order', data: orderData }, companyInfo, filename);
  }

  static async downloadSalesOrderPDF(orderData: any, companyInfo?: any, filename?: string): Promise<void> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const number = orderData.orderNumber || 'order';
    if ((await this.getSelectedInvoiceLayout()) === 'sales_tax') {
      const { downloadSalesTaxOrderPDF } = require('./pdf-sales-tax-invoice');
      await downloadSalesTaxOrderPDF(
        orderData,
        finalCompanyInfo,
        filename || `Sales_Order_${number}.pdf`
      );
      return;
    }
    const { createSalesOrderPDFData } = require('./pdf-generator');
    const pdfData = createSalesOrderPDFData(orderData, finalCompanyInfo);
    await this.downloadPDF(pdfData, filename || `Sales_Order_${number}.pdf`);
  }

  static async generateSalesOrderPDFBlob(orderData: any, companyInfo?: any): Promise<Blob> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    if ((await this.getSelectedInvoiceLayout()) === 'sales_tax') {
      const { generateSalesTaxOrderPDFBlob } = require('./pdf-sales-tax-invoice');
      return generateSalesTaxOrderPDFBlob(orderData, finalCompanyInfo);
    }
    const { createSalesOrderPDFData } = require('./pdf-generator');
    const pdfData = createSalesOrderPDFData(orderData, finalCompanyInfo);
    return this.generatePDFBlob(pdfData);
  }

  static async downloadDeliveryPDF(deliveryData: any, companyInfo?: any, filename?: string): Promise<void> {
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const number = deliveryData.deliveryNumber || 'delivery';
    if ((await this.getSelectedInvoiceLayout()) === 'sales_tax') {
      const { downloadSalesTaxDeliveryPDF } = require('./pdf-sales-tax-invoice');
      await downloadSalesTaxDeliveryPDF(
        deliveryData,
        finalCompanyInfo,
        filename || `Delivery_Note_${number}.pdf`
      );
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
    if ((await this.getSelectedInvoiceLayout()) === 'sales_tax') {
      const { generateSalesTaxDeliveryPDFBlob } = require('./pdf-sales-tax-invoice');
      return generateSalesTaxDeliveryPDFBlob(deliveryData, finalCompanyInfo);
    }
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
    const blob = await this.generateDeliveryPDFBlob(deliveryData, companyInfo);
    await this.printPdfBlob(blob);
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
    const blob = await this.generateSalesOrderPDFBlob(orderData, companyInfo);
    await this.printPdfBlob(blob);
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

    // Sales Tax Invoice format (selected in Settings → PDF Reports)
    if (isSales && (await this.getSelectedInvoiceLayout()) === 'sales_tax') {
      const { downloadSalesTaxInvoicePDF } = require('./pdf-sales-tax-invoice');
      await downloadSalesTaxInvoicePDF(
        invoiceData,
        finalCompanyInfo,
        filename || `Sales_Tax_Invoice_${number}.pdf`
      );
      return;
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

    if (isSales && (await this.getSelectedInvoiceLayout()) === 'sales_tax') {
      const { generateSalesTaxInvoicePDFBlob } = require('./pdf-sales-tax-invoice');
      return generateSalesTaxInvoicePDFBlob(invoiceData, finalCompanyInfo);
    }

    const { createInvoicePDFData } = require('./pdf-generator');
    const pdfData = createInvoicePDFData(invoiceData, finalCompanyInfo);
    return this.generatePDFBlob(pdfData);
  }

  /** Open invoice PDF in a new tab and trigger the browser print dialog. */
  static async printInvoicePDF(invoiceData: any, companyInfo?: any): Promise<void> {
    const blob = await this.generateInvoicePDFBlob(invoiceData, companyInfo);
    await this.printPdfBlob(blob);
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
