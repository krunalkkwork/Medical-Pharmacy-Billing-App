// Formatting helpers. Indian numbering (lakh/crore grouping) and ₹.

const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrFmt0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat('en-IN');

export const inr = (v) => inrFmt.format(Number(v) || 0);
export const inr0 = (v) => inrFmt0.format(Math.round(Number(v) || 0));
export const num = (v) => numFmt.format(Number(v) || 0);

/** Compact ₹ for charts and KPI tiles: ₹1.2L, ₹3.4K */
export function inrCompact(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(1)}L`;
  if (Math.abs(n) >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
}

/** Split ₹ into symbol, whole and paise so the payable figure can be typeset. */
export function inrParts(v) {
  const s = inr(v);
  const m = s.match(/^(-?)(₹)\s?([\d,]+)(\.(\d+))?$/);
  if (!m) return { sign: '', symbol: '₹', whole: s, paise: '' };
  return { sign: m[1], symbol: m[2], whole: m[3], paise: m[5] || '00' };
}

export const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toDate(d) {
  return d instanceof Date ? d : new Date(d);
}
export function fmtDate(d) {
  if (!d) return '—';
  const x = toDate(d);
  return `${String(x.getDate()).padStart(2, '0')} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
}
/** Expiry as printed on Indian packs: MM/YYYY */
export function fmtExpiry(d) {
  if (!d) return '—';
  const x = toDate(d);
  return `${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
}
export function fmtMonthYear(d) {
  const x = toDate(d);
  return `${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
}
export function fmtTime(d) {
  const x = toDate(d);
  return x.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}
export function fmtDateTime(d) {
  return `${fmtDate(d)}, ${fmtTime(d)}`;
}
export function fmtShortDay(d) {
  const x = toDate(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]}`;
}

/** "2h ago", "Yesterday", "12 Dec" */
export function relTime(d) {
  const x = toDate(d);
  const diff = (Date.now() - x.getTime()) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400 && x.getDate() === new Date().getDate()) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 172800) return 'Yesterday';
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return fmtShortDay(x);
}

export const DAY = 86400000;
export function startOfDay(d = new Date()) {
  const x = new Date(toDate(d));
  x.setHours(0, 0, 0, 0);
  return x;
}
export function daysBetween(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
}
export function isoDate(d) {
  const x = toDate(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/** 98765 43210 */
export function fmtMobile(m = '') {
  const d = String(m).replace(/\D/g, '');
  if (d.length === 10) return `${d.slice(0, 5)} ${d.slice(5)}`;
  return m;
}

export function pluralize(n, one, many = `${one}s`) {
  return `${num(n)} ${n === 1 ? one : many}`;
}

export const cx = (...a) => a.filter(Boolean).join(' ');
