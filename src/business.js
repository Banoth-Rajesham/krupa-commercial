// Krupa Enterprises' own details. The invoice and work order PDFs are printed from these.
export const BUSINESS = {
  name: 'KRUPA ENTERPRISES',
  displayName: 'Krupa Enterprises',
  addressLines: ['3-3-5/56/5/4/1/A, SRI NAGAR COLONY, RAMANTHAPUR', 'HYDERABAD, 500013'],
  supplierCode: 'LK01180-00',
  stampUrl: '/api/stamp', // behind the sign-in, so nobody else can copy the stamp,
};

// The online address, used for customers' links that are made on your own computer.
export const WEBSITE = 'https://krupa-commercial.vercel.app';

export const DEFAULT_DETAILS = {
  fromPhone: '7674902277, 9182874261',
  fromEmail: 'Krupaenterprisess777@gmail.com',
  fromGstn: '36MUHPS6665J1ZK',
  acNo: '770305500037',
  ifsc: 'ICIC0007703',
  bankHolder: 'Krupa Enterprises',
};

// Every work order invoice is addressed to Blue Star. The site and end customer printed on their order are not used.
export const WORK_ORDER_CUSTOMER = {
  customerGstn: '36AAACB4487D1ZT',
  customerName: 'BLUE STAR LIMITED',
  customerAddress: 'Ashoka Raghupati Chambers, No 1-10-60-64\n4th Floor, S P Road, Begumpet,\nHyderabad, Telangana- 500016 India\nState: TELANGANA Code: 36',
};

// Used when an uploaded work order shows the GSTIN but not the full address.
export const KNOWN_CUSTOMERS = [WORK_ORDER_CUSTOMER];

export const FIRST_INVOICE_NO = 'KE0034';
export const FIRST_QUOTATION_NO = 'KE-Q-001';
export const QUOTATION_VALID_DAYS = 15;
export const FIRST_WORK_ORDER_NO = 'KE-BSL-077'; // KE-BSL-076 was issued on 16-12-2026
