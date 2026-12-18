// Inventory domain rules: stock status, expiry status, FEFO.
import { daysBetween, round2 } from './format';

export const EXPIRY = { EXPIRED: 'expired', SOON: 'soon', SAFE: 'safe' };
export const STOCK = { IN: 'in', LOW: 'low', OUT: 'out' };

export function daysToExpiry(batch, today = new Date()) {
  return daysBetween(today, batch.expDate);
}

export function expiryStatus(batch, soonDays = 90, today = new Date()) {
  const d = daysToExpiry(batch, today);
  if (d < 0) return EXPIRY.EXPIRED;
  if (d <= soonDays) return EXPIRY.SOON;
  return EXPIRY.SAFE;
}

/** Batches that can legally be sold today: in stock and not expired. */
export function sellableBatches(med, today = new Date()) {
  return med.batches.filter((b) => b.qty > 0 && daysToExpiry(b, today) >= 0);
}

/** First Expiry, First Out: earliest-expiring sellable batch first. */
export function fefoSort(batches) {
  return [...batches].sort((a, b) => new Date(a.expDate) - new Date(b.expDate));
}
export function fefoBatch(med, today = new Date()) {
  return fefoSort(sellableBatches(med, today))[0] || null;
}

export function sellableQty(med, today = new Date()) {
  return sellableBatches(med, today).reduce((s, b) => s + b.qty, 0);
}
export function totalQty(med) {
  return med.batches.reduce((s, b) => s + b.qty, 0);
}
export function expiredQty(med, today = new Date()) {
  return med.batches.filter((b) => daysToExpiry(b, today) < 0).reduce((s, b) => s + b.qty, 0);
}

export function stockStatus(med, today = new Date()) {
  const q = sellableQty(med, today);
  if (q <= 0) return STOCK.OUT;
  if (q <= med.minStock) return STOCK.LOW;
  return STOCK.IN;
}

/** Worst expiry status across batches that still hold stock. */
export function medExpiryStatus(med, soonDays = 90, today = new Date()) {
  const withStock = med.batches.filter((b) => b.qty > 0);
  if (withStock.some((b) => expiryStatus(b, soonDays, today) === EXPIRY.EXPIRED)) return EXPIRY.EXPIRED;
  if (withStock.some((b) => expiryStatus(b, soonDays, today) === EXPIRY.SOON)) return EXPIRY.SOON;
  return EXPIRY.SAFE;
}

export function nearestExpiry(med) {
  const withStock = fefoSort(med.batches.filter((b) => b.qty > 0));
  return withStock[0]?.expDate || null;
}

/** Price range shown in search: MRP/selling of the FEFO batch. */
export function displayPrice(med, today = new Date()) {
  const b = fefoBatch(med, today) || fefoSort(med.batches)[0];
  return b ? b.sellingPrice : 0;
}

export function stockValue(med, basis = 'purchase') {
  return round2(med.batches.reduce((s, b) => s + b.qty * (basis === 'purchase' ? b.purchasePrice : b.mrp), 0));
}
export function batchValue(b, basis = 'purchase') {
  return round2(b.qty * (basis === 'purchase' ? b.purchasePrice : b.mrp));
}

export const RX_SCHEDULES = ['H', 'H1', 'X'];
export function requiresRx(med) {
  return RX_SCHEDULES.includes(med.schedule);
}

export function searchMedicines(medicines, q) {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const words = s.split(/\s+/);
  const scored = [];
  for (const m of medicines) {
    if (m.barcode && m.barcode === s) {
      scored.push({ m, score: 1000 });
      continue;
    }
    const hay = `${m.name} ${m.brand} ${m.generic} ${m.strength} ${m.manufacturer} ${m.category}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 0;
    const name = m.name.toLowerCase();
    if (name.startsWith(s)) score += 60;
    else if (name.includes(s)) score += 40;
    if (m.brand.toLowerCase().startsWith(s)) score += 30;
    if (m.generic.toLowerCase().includes(s)) score += 15;
    score += Math.min(10, sellableQty(m) / 50);
    scored.push({ m, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((x) => x.m);
}
