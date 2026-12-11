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

  static async downloadPurchaseOrderPDF(orderData: any, companyInfo?: any, filename?: string): Promise<void> {
    const { createPurchaseOrderPDFData } = require('./pdf-generator');
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const pdfData = createPurchaseOrderPDFData(orderData, finalCompanyInfo);
    await this.downloadPDF(pdfData, filename);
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
  static async printPdfBlob(blob: Blob): Promise<void> {
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      URL.revokeObjectURL(url);
      throw new Error('Pop-up blocked. Allow pop-ups to print.');
    }
    const cleanup = () => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    };
    const triggerPrint = () => {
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
    const blob = await this.generateGoodsReceivingPDFBlob(grnData, companyInfo);
    await this.printPdfBlob(blob);
  }

  static async printPurchaseOrderPDF(orderData: any, companyInfo?: any): Promise<void> {
    const blob = await this.generatePurchaseOrderPDFBlob(orderData, companyInfo);
    await this.printPdfBlob(blob);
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
    const { createGoodsReceivingPDFData } = require('./pdf-generator');
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const pdfData = createGoodsReceivingPDFData(grnData, finalCompanyInfo);
    await this.downloadPDF(pdfData, filename);
  }

  static async generatePurchaseOrderPDFBlob(orderData: any, companyInfo?: any): Promise<Blob> {
    const { createPurchaseOrderPDFData } = require('./pdf-generator');
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const pdfData = createPurchaseOrderPDFData(orderData, finalCompanyInfo);
    return this.generatePDFBlob(pdfData);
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
    const { createGoodsReceivingPDFData } = require('./pdf-generator');
    const finalCompanyInfo = companyInfo || this.getCompanyInfo();
    const pdfData = createGoodsReceivingPDFData(grnData, finalCompanyInfo);
    return this.generatePDFBlob(pdfData);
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
