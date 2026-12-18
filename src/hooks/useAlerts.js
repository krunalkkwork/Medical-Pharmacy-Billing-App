import { useMemo } from 'react';
import { useStore } from '../services/store';
import { EXPIRY, STOCK, daysToExpiry, expiryStatus, sellableQty, stockStatus } from '../utils/inventory';

/** Live low-stock and expiry alerts derived from current inventory. */
export function useAlerts() {
  const { state } = useStore();
  const soon = state.settings.expirySoonDays;
  return useMemo(() => {
    const low = [];
    const out = [];
    const expired = [];
    const expiring = [];
    for (const m of state.medicines) {
      const st = stockStatus(m);
      if (st === STOCK.LOW) low.push({ med: m, qty: sellableQty(m) });
      if (st === STOCK.OUT) out.push({ med: m, qty: 0 });
      for (const b of m.batches) {
        if (b.qty <= 0) continue;
        const es = expiryStatus(b, soon);
        if (es === EXPIRY.EXPIRED) expired.push({ med: m, batch: b, days: daysToExpiry(b) });
        else if (es === EXPIRY.SOON) expiring.push({ med: m, batch: b, days: daysToExpiry(b) });
      }
    }
    expiring.sort((a, b) => a.days - b.days);
    expired.sort((a, b) => a.days - b.days);
    low.sort((a, b) => a.qty / a.med.minStock - b.qty / b.med.minStock);
    return { low, out, expired, expiring, count: low.length + out.length + expired.length + expiring.filter((e) => e.days <= 30).length };
  }, [state.medicines, soon]);
}
