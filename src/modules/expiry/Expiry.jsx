import { useMemo, useState } from 'react';
import { Ban, CalendarClock, CheckCircle2, Download, Search, ShieldAlert, X } from 'lucide-react';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';
import { ConfirmDialog } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/Field';
import { ColdBadge, RxBadge } from '../../components/ui/Badges';
import { SortTh, sortBy } from '../../components/ui/Table';
import { cx, fmtExpiry, inr, num, pluralize } from '../../utils/format';
import { daysToExpiry } from '../../utils/inventory';

const BUCKETS = [
  { id: 'expired', label: 'Expired', hint: 'Blocked from billing', tone: 'danger', test: (d) => d < 0 },
  { id: '30', label: 'Within 30 days', hint: 'Sell first or return', tone: 'danger', test: (d) => d >= 0 && d <= 30 },
  { id: '60', label: '31 to 60 days', hint: 'Plan returns', tone: 'warning', test: (d) => d > 30 && d <= 60 },
  { id: '90', label: '61 to 90 days', hint: 'Keep an eye on these', tone: 'info', test: (d) => d > 60 && d <= 90 },
];

export default function Expiry({ go }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const [bucket, setBucket] = useState('all');
  const [q, setQ] = useState('');
  const [supplier, setSupplier] = useState('');
  const [sort, setSort] = useState({ field: 'days', dir: 'asc' });
  const [writeOff, setWriteOff] = useState(null);
  const [bulk, setBulk] = useState(false);

  const all = useMemo(() => {
    const out = [];
    for (const m of state.medicines) {
      for (const b of m.batches) {
        if (b.qty <= 0) continue;
        const d = daysToExpiry(b);
        const bk = BUCKETS.find((x) => x.test(d));
        if (!bk) continue;
        out.push({ m, b, d, bucket: bk.id, value: b.qty * b.purchasePrice, mrpValue: b.qty * b.mrp });
      }
    }
    return out;
  }, [state.medicines]);

  const counts = useMemo(() => {
    const c = {};
    for (const bk of BUCKETS) {
      const rows = all.filter((r) => r.bucket === bk.id);
      c[bk.id] = { n: rows.length, value: rows.reduce((s, r) => s + r.value, 0), qty: rows.reduce((s, r) => s + r.b.qty, 0) };
    }
    return c;
  }, [all]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = all;
    if (bucket !== 'all') list = list.filter((r) => r.bucket === bucket);
    if (s) list = list.filter((r) => `${r.m.name} ${r.m.brand} ${r.m.generic} ${r.b.batchNo}`.toLowerCase().includes(s));
    if (supplier) list = list.filter((r) => r.b.supplierId === supplier);
    return sortBy(list, sort, { name: (r) => r.m.name, days: (r) => r.d, qty: (r) => r.b.qty, value: (r) => r.value });
  }, [all, bucket, q, supplier, sort]);

  const expiredRows = all.filter((r) => r.bucket === 'expired');
  const supName = (id) => state.suppliers.find((s) => s.id === id)?.name || '—';

  const exportCsv = () => {
    const lines = [['Medicine', 'Brand', 'Batch', 'Expiry', 'Days left', 'Qty', 'Purchase value', 'MRP value', 'Supplier'],
      ...rows.map((r) => [r.m.name, r.m.brand, r.b.batchNo, fmtExpiry(r.b.expDate), r.d, r.b.qty, r.value.toFixed(2), r.mrpValue.toFixed(2), supName(r.b.supplierId)])];
    const csv = lines.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'medora-expiry.csv';
    a.click();
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Expiry management</h1>
          <p>Batches expiring in the next 90 days, nearest first. Expired batches can't be added to a bill.</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={exportCsv} disabled={!rows.length}><Download /> Export list</button>
          {expiredRows.length > 0 && <button className="btn btn-danger" onClick={() => setBulk(true)}><Ban /> Write off all expired</button>}
        </div>
      </div>

      <div className="expiry-buckets">
        {BUCKETS.map((bk) => (
          <button key={bk.id} className={cx('expiry-bucket', `tone-${bk.tone}`, bucket === bk.id && 'is-active')} onClick={() => setBucket(bucket === bk.id ? 'all' : bk.id)} aria-pressed={bucket === bk.id}>
            <div className="row-between">
              <span className="stat-label">{bk.label}</span>
              <span className={cx('badge', `badge-${bk.tone}`, 'badge-dot')}>{counts[bk.id].n}</span>
            </div>
            <div className="stat-value num">{inr(counts[bk.id].value)}</div>
            <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>{num(counts[bk.id].qty)} units · {bk.hint}</div>
          </button>
        ))}
      </div>

      <section className="panel">
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Search medicine or batch" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search expiring batches" />
            {q && <span className="input-suffix"><button className="btn btn-ghost btn-icon btn-sm" onClick={() => setQ('')} aria-label="Clear search"><X /></button></span>}
          </div>
          <label className={cx('filter-chip', supplier && 'active')}>
            Supplier
            <select value={supplier} onChange={(e) => setSupplier(e.target.value)} aria-label="Supplier filter">
              <option value="">All</option>
              {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          {bucket !== 'all' && <button className="filter-chip active" onClick={() => setBucket('all')}>{BUCKETS.find((b) => b.id === bucket).label} <X size={12} /></button>}
          <span className="subtle num" style={{ marginLeft: 'auto', fontSize: 'var(--text-xs)' }}>{pluralize(rows.length, 'batch', 'batches')} · {inr(rows.reduce((s, r) => s + r.value, 0))} at purchase rate</span>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={all.length ? Search : CheckCircle2} title={all.length ? 'Nothing matches these filters' : 'No batches expire in the next 90 days'}>
            {all.length ? 'Try clearing the search or supplier filter.' : 'Your stock is in good shape.'}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <SortTh label="Medicine" field="name" sort={sort} onSort={setSort} />
                  <th>Batch</th>
                  <SortTh label="Expires" field="days" sort={sort} onSort={setSort} />
                  <SortTh label="Qty" field="qty" sort={sort} onSort={setSort} className="num" />
                  <SortTh label="Value" field="value" sort={sort} onSort={setSort} className="num" />
                  <th className="desktop-only">Supplier</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.b.id} className={r.d < 0 ? 'row-danger' : ''}>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <a className="cell-title" href={`#/inventory/${r.m.id}`}>{r.m.name}</a>
                        <RxBadge schedule={r.m.schedule} />
                        {r.m.coldChain && <ColdBadge />}
                      </div>
                      <div className="cell-sub">{r.m.brand}</div>
                    </td>
                    <td className="mono">{r.b.batchNo}</td>
                    <td>
                      <div className="num">{fmtExpiry(r.b.expDate)}</div>
                      <div className={cx('cell-sub', r.d < 0 ? 'text-danger' : r.d <= 30 ? 'text-danger' : r.d <= 60 ? 'text-warning' : '')}>
                        {r.d < 0 ? `Expired ${-r.d} ${-r.d === 1 ? 'day' : 'days'} ago` : r.d === 0 ? 'Expires today' : `${r.d} days left`}
                      </div>
                    </td>
                    <td className="num">{num(r.b.qty)}</td>
                    <td className="num">
                      <div className="strong">{inr(r.value)}</div>
                      <div className="cell-sub">MRP {inr(r.mrpValue)}</div>
                    </td>
                    <td className="desktop-only muted truncate" style={{ maxWidth: 200 }}>{supName(r.b.supplierId)}</td>
                    <td className="num">
                      {r.d < 0 ? (
                        <button className="btn btn-sm btn-danger-ghost" onClick={() => setWriteOff(r)}><Ban /> Write off</button>
                      ) : (
                        <button className="btn btn-sm btn-ghost" onClick={() => go(`inventory/${r.m.id}`)}>View</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="callout callout-info" style={{ marginTop: 16 }}>
        <ShieldAlert />
        <div>Billing always offers the earliest-expiring safe batch first (FEFO), so stock in the 30-day group is sold before newer batches. <CalendarClock size={13} style={{ verticalAlign: '-2px' }} /> The warning window is {state.settings.expirySoonDays} days and can be changed in Settings.</div>
      </div>

      {writeOff && (
        <ConfirmDialog
          title={`Write off batch ${writeOff.b.batchNo}?`}
          description={`${writeOff.b.qty} units of ${writeOff.m.name}, worth ${inr(writeOff.value)} at purchase rate, will be removed from stock.`}
          confirmLabel="Write off"
          danger
          onClose={() => setWriteOff(null)}
          onConfirm={() => { actions.adjustBatch(writeOff.m.id, writeOff.b.id, 0, 'Expired', 'writeoff'); toast.success('Batch written off', `${writeOff.m.name} · ${writeOff.b.batchNo}`); setWriteOff(null); }}
        />
      )}
      {bulk && (
        <ConfirmDialog
          title={`Write off ${pluralize(expiredRows.length, 'expired batch', 'expired batches')}?`}
          description={`${num(counts.expired.qty)} units worth ${inr(counts.expired.value)} at purchase rate will be removed from stock. Keep the packs aside for supplier return or disposal.`}
          confirmLabel="Write off all"
          danger
          onClose={() => setBulk(false)}
          onConfirm={() => { expiredRows.forEach((r) => actions.adjustBatch(r.m.id, r.b.id, 0, 'Expired', 'writeoff')); toast.success('Expired stock written off', pluralize(expiredRows.length, 'batch', 'batches')); setBulk(false); }}
        />
      )}
    </div>
  );
}
