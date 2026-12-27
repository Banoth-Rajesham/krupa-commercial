import { AirVent, Droplets, ShieldCheck } from 'lucide-react';

export const RATE_CARDS = [
  { key: 'ac', route: 'ac-rates', title: 'AC rates', icon: AirVent },
  { key: 'amc', route: 'amc-rates', title: 'AMC rates', icon: ShieldCheck },
  { key: 'water', route: 'water-purifier-rates', title: 'Water purifier rates', icon: Droplets },
];

// Charges are saved without GST. The GST and the total are always worked out from the charge.
export const RATE_GST = 18;
export const withGst = charge => {
  const gst = Math.round(Number(charge) * RATE_GST) / 100;
  return { gst, total: Number(charge) + gst };
};

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', trailingZeroDisplay: 'stripIfInteger' });
export const showRate = value => (value === null || value === undefined || value === '' ? '-' : rupees.format(value));
