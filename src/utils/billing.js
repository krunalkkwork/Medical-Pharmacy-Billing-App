// Bill arithmetic. Indian retail pharmacy prices are GST-inclusive (MRP includes
// tax), so GST is extracted from the line amount after discount rather than
// added on top. Each line carries its own GST rate; nothing assumes one rate.
import { round2 } from './format';

export function lineAmounts(line) {
  const gross = round2(line.qty * line.unitPrice);
  const discount = round2((gross * (Number(line.discountPct) || 0)) / 100);
  const net = round2(gross - discount);
  const rate = Number(line.gstRate) || 0;
  const taxable = round2(net / (1 + rate / 100));
  const gst = round2(net - taxable);
  return { gross, discount, net, taxable, gst, rate };
}

export function billTotals(lines, extraDiscountPct = 0) {
  let gross = 0, lineDiscount = 0, net = 0, qty = 0;
  const byRate = {};
  for (const l of lines) {
    const a = lineAmounts(l);
    gross += a.gross;
    lineDiscount += a.discount;
    net += a.net;
    qty += l.qty;
  }
  gross = round2(gross);
  lineDiscount = round2(lineDiscount);
  net = round2(net);
  const billDiscount = round2((net * (Number(extraDiscountPct) || 0)) / 100);
  const afterDiscount = round2(net - billDiscount);
  // Spread bill-level discount proportionally across lines before extracting tax.
  const factor = net > 0 ? afterDiscount / net : 1;
  let taxable = 0, gst = 0;
  for (const l of lines) {
    const a = lineAmounts(l);
    const lineNet = round2(a.net * factor);
    const t = round2(lineNet / (1 + a.rate / 100));
    taxable += t;
    gst += lineNet - t;
    if (!byRate[a.rate]) byRate[a.rate] = { rate: a.rate, taxable: 0, gst: 0 };
    byRate[a.rate].taxable += t;
    byRate[a.rate].gst += lineNet - t;
  }
  taxable = round2(taxable);
  gst = round2(gst);
  const total = Math.round(afterDiscount);
  const roundOff = round2(total - afterDiscount);
  return {
    items: lines.length,
    qty,
    gross,
    lineDiscount,
    billDiscount,
    discount: round2(lineDiscount + billDiscount),
    taxable,
    gst,
    cgst: round2(gst / 2),
    sgst: round2(gst / 2),
    gstBreakup: Object.values(byRate)
      .map((r) => ({ rate: r.rate, taxable: round2(r.taxable), gst: round2(r.gst) }))
      .sort((a, b) => a.rate - b.rate),
    roundOff,
    total,
  };
}

/** Indian financial year label, e.g. 26-27 for Dec 2026. */
export function fyLabel(d = new Date()) {
  const y = d.getFullYear();
  const start = d.getMonth() >= 3 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

export function formatInvoiceNo(prefix, seq, d = new Date()) {
  return `${prefix}/${fyLabel(d)}/${String(seq).padStart(5, '0')}`;
}

export const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash', short: 'Cash', key: '1' },
  { id: 'upi', label: 'UPI', short: 'UPI', key: '2' },
  { id: 'debit', label: 'Debit card', short: 'Debit', key: '3' },
  { id: 'credit', label: 'Credit card', short: 'Credit', key: '4' },
  { id: 'other', label: 'Other', short: 'Other', key: '5' },
];
export const paymentLabel = (id) => PAYMENT_METHODS.find((p) => p.id === id)?.label || id;
