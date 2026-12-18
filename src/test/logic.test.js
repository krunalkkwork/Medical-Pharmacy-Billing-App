import { describe, expect, it } from 'vitest';
import { billTotals, fyLabel, formatInvoiceNo, lineAmounts } from '../utils/billing';
import { EXPIRY, expiryStatus, fefoBatch, sellableBatches, stockStatus, STOCK, searchMedicines } from '../utils/inventory';
import { generateDemoData } from '../services/mockData';

const day = 86400000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * day).toISOString();

describe('billing maths', () => {
  it('works GST back out of an inclusive price', () => {
    const a = lineAmounts({ qty: 2, unitPrice: 112, discountPct: 0, gstRate: 12 });
    expect(a.net).toBe(224);
    expect(a.taxable).toBeCloseTo(200, 2);
    expect(a.gst).toBeCloseTo(24, 2);
  });

  it('applies line and bill discounts before tax, and rounds the total', () => {
    const lines = [
      { qty: 1, unitPrice: 105, discountPct: 10, gstRate: 5 },
      { qty: 3, unitPrice: 33.33, discountPct: 0, gstRate: 12 },
    ];
    const t = billTotals(lines, 5);
    expect(t.gross).toBeCloseTo(204.99, 2);
    expect(t.lineDiscount).toBeCloseTo(10.5, 2);
    expect(t.discount).toBeCloseTo(t.lineDiscount + t.billDiscount, 2);
    expect(Number.isInteger(t.total)).toBe(true);
    expect(t.cgst).toBeCloseTo(t.sgst, 2);
    expect(t.gstBreakup.map((g) => g.rate)).toEqual([5, 12]);
    expect(t.taxable + t.gst + t.roundOff).toBeCloseTo(t.total, 1);
  });

  it('labels the Indian financial year correctly', () => {
    expect(fyLabel(new Date(2027, 2, 31))).toBe('26-27');
    expect(fyLabel(new Date(2027, 3, 1))).toBe('27-28');
    expect(formatInvoiceNo('MED', 7, new Date(2026, 11, 18))).toBe('MED/26-27/00007');
  });
});

describe('inventory rules', () => {
  const med = {
    minStock: 12,
    batches: [
      { id: 'a', qty: 5, expDate: iso(-3) },
      { id: 'b', qty: 8, expDate: iso(200) },
      { id: 'c', qty: 4, expDate: iso(40) },
      { id: 'd', qty: 0, expDate: iso(20) },
    ],
  };
  it('never offers expired or empty batches', () => {
    expect(sellableBatches(med).map((b) => b.id).sort()).toEqual(['b', 'c']);
  });
  it('picks the earliest-expiring safe batch first (FEFO)', () => {
    expect(fefoBatch(med).id).toBe('c');
  });
  it('classifies expiry and stock', () => {
    expect(expiryStatus(med.batches[0], 90)).toBe(EXPIRY.EXPIRED);
    expect(expiryStatus(med.batches[2], 90)).toBe(EXPIRY.SOON);
    expect(expiryStatus(med.batches[1], 90)).toBe(EXPIRY.SAFE);
    expect(stockStatus(med)).toBe(STOCK.LOW);
    expect(stockStatus({ minStock: 1, batches: [{ qty: 3, expDate: iso(-1) }] })).toBe(STOCK.OUT);
  });
});

describe('demo data', () => {
  const data = generateDemoData();
  it('is internally consistent', () => {
    const inv = data.bills.map((b) => b.invoiceNo);
    expect(new Set(inv).size).toBe(inv.length);
    for (const m of data.medicines) {
      expect([0, 5, 12, 18]).toContain(m.gstRate);
      for (const b of m.batches) {
        expect(b.qty).toBeGreaterThanOrEqual(0);
        expect(b.sellingPrice).toBeLessThanOrEqual(b.mrp);
      }
    }
    const walkInRx = data.bills.filter((b) => !b.patientId && b.items.some((i) => i.schedule !== 'OTC'));
    expect(walkInRx).toHaveLength(0);
  });
  it('finds medicines by barcode first', () => {
    const m = data.medicines[3];
    expect(searchMedicines(data.medicines, m.barcode)[0].id).toBe(m.id);
  });
});
