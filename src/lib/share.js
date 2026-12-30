import { WEBSITE } from '../business';
import { apiRequest } from '../api';
import { buildPdf } from './files';

export const onThisComputer = ['localhost', '127.0.0.1'].includes(window.location.hostname);

// Puts the saved quotation's PDF on the server and returns the customer's link. The link stays the same when it is shared again.
export async function shareQuotation(doc) {
  const body = await buildPdf('Quotation', doc);
  const { token } = await apiRequest(`quotations/${encodeURIComponent(doc.invoiceNo)}/link?version=${doc.editedAt ?? ''}`,
    { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body });
  // A customer cannot open an address on this computer, so there the link leads to the online website.
  return `${onThisComputer ? WEBSITE : window.location.origin}/quotation.html#${token}`;
}
