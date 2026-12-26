import { FIRST_INVOICE_NO, FIRST_QUOTATION_NO, FIRST_WORK_ORDER_NO } from '../business';

// The three documents share one form and one list page. Only invoices and work orders count as sales.
export const DOC_TYPES = {
  Quotation: { word: 'quotation', title: 'Quotation', plural: 'Quotations', route: 'quotation', list: 'quotations', file: 'Quotation', first: FIRST_QUOTATION_NO },
  GST: { word: 'invoice', title: 'Invoice', plural: 'Invoices', route: 'invoice', list: 'invoices', file: 'Invoice', first: FIRST_INVOICE_NO },
  WorkOrder: { word: 'work order', title: 'Work order', plural: 'Work orders', route: 'work-order', list: 'work-orders', file: 'Work-order', first: FIRST_WORK_ORDER_NO },
};

export const countsAsSale = (type, doc) => type === 'GST' || (type === 'WorkOrder' && doc.addToLedger !== false);
