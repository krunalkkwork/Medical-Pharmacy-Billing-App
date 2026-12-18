import { useMemo, useState } from 'react';
import { BarChart3, Boxes, Download, Printer, ReceiptText, Search, Users, X } from 'lucide-react';
import { useStore } from '../../services/store';
import { EmptyState, Segmented } from '../../components/ui/Field';
import { AreaChart, BarChart, Donut, RankList } from '../../components/charts/Charts';
import { Pagination, SortTh, sortBy } from '../../components/ui/Table';
import { cx, DAY, fmtDate, fmtDateTime, fmtShortDay, inr, inrCompact, num, pluralize, startOfDay } from '../../utils/format';
import { PAYMENT_METHODS, paymentLabel } from '../../utils/billing';
import { stockValue, sellableQty } from '../../utils/inventory';
import { BillDetails } from '../billing/Invoice';

const PAY_COLORS = { cash: 'var(--chart-1)', upi: 'var(--chart-2)', debit: 'var(--chart-3)', credit: 'var(--chart-4)', other: 'var(--chart-5)' };
const RANGES = [
  { value: 'today', label: 'Today' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All' },
];

function rangeStart(r) {
  const today = startOfDay();
  if (r === 'today') return today;
  if (r === '7') return new Date(today.getTime() - 6 * DAY);
  if (r === '30') return new Date(today.getTime() - 29 * DAY);
  if (r === 'month') return new Date(today.getFullYear(), today.getMonth(), 1);
  return new Date(0);
}

function csvDownload(rows, name) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
}

export default function Reports({ route, go }) {
  const { state } = useStore();
  const [tab, setTab] = useState(route.query.get('tab') || 'sales');
  const [range, setRange] = useState('30');
  const billId = route.query.get('bill');
  const openBill = billId ? state.bills.find((b) => b.id === billId) : null;

  const start = rangeStart(range);
  const bills = useMemo(() => state.bills.filter((b) => b.status !== 'void' && new Date(b.createdAt) >= start), [state.bills, start.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchTab = (t) => { setTab(t); go(`reports?tab=${t}`); };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Sales &amp; reports</h1>
          <p>Figures come from bills saved in this browser. GST shown is what was charged on those bills.</p>
        </div>
        <div className="page-actions">
          {tab !== 'inventory' && <Segmented value={range} onChange={setRange} options={RANGES} label="Date range" />}
        </div>
      </div>

      <div className="tabs" role="tablist" style={{ marginBottom: 18 }}>
        {[['sales', 'Sales', BarChart3], ['bills', 'Bills', ReceiptText], ['patients', 'Patients', Users], ['inventory', 'Inventory value', Boxes]].map(([v, l, I]) => (
          <button key={v} role="tab" aria-selected={tab === v} onClick={() => switchTab(v)}><I size={14} /> {l}</button>
        ))}
      </div>

      {tab === 'sales' && <SalesTab bills={bills} range={range} start={start} />}
      {tab === 'bills' && <BillsTab bills={bills} go={go} />}
      {tab === 'patients' && <PatientsTab bills={bills} go={go} />}
      {tab === 'inventory' && <InventoryTab />}

      {openBill && <BillDetails bill={openBill} onClose={() => go(`reports?tab=${tab}`)} go={go} />}
    </div>
  );
}

function SalesTab({ bills, range, start }) {
  const [gran, setGran] = useState('day');
  const s = useMemo(() => {
    const total = bills.reduce((a, b) => a + b.totals.total, 0);
    const gst = bills.reduce((a, b) => a + b.totals.gst, 0);
    const disc = bills.reduce((a, b) => a + b.totals.discount, 0);
    const units = bills.reduce((a, b) => a + b.totals.qty, 0);
    const pay = PAYMENT_METHODS.map((p) => ({ label: p.label, color: PAY_COLORS[p.id], value: bills.filter((b) => b.payment.method === p.id).reduce((a, b) => a + b.totals.total, 0), n: bills.filter((b) => b.payment.method === p.id).length })).filter((p) => p.value > 0);
    const meds = new Map();
    for (const b of bills) for (const it of b.items) {
      const m = meds.get(it.medicineId) || { key: it.medicineId, label: it.name, value: 0, qty: 0 };
      m.value += it.qty * it.unitPrice * (1 - (it.discountPct || 0) / 100);
      m.qty += it.qty;
      meds.set(it.medicineId, m);
    }
    const top = [...meds.values()].sort((a, b) => b.value - a.value).slice(0, 8).map((m) => ({ ...m, sub: `${num(m.qty)} sold` }));
    const slabs = new Map();
    for (const b of bills) for (const g of b.totals.gstBreakup || []) {
      const x = slabs.get(g.rate) || { rate: g.rate, taxable: 0, gst: 0 };
      x.taxable += g.taxable;
      x.gst += g.gst;
      slabs.set(g.rate, x);
    }
    return { total, gst, disc, units, pay, top, slabs: [...slabs.values()].sort((a, b) => a.rate - b.rate) };
  }, [bills]);

  const series = useMemo(() => {
    const today = startOfDay();
    const first = range === 'all' ? startOfDay(bills.length ? bills[bills.length - 1].createdAt : today) : startOfDay(start);
    const days = Math.max(1, Math.round((today - first) / DAY) + 1);
    if (gran === 'month' || days > 120) {
      const map = new Map();
      for (const b of bills) {
        const d = new Date(b.createdAt);
        const k = `${d.getFullYear()}-${d.getMonth()}`;
        const x = map.get(k) || { label: d.toLocaleString('en-IN', { month: 'short' }), value: 0, n: 0, t: new Date(d.getFullYear(), d.getMonth(), 1).getTime() };
        x.value += b.totals.total;
        x.n += 1;
        map.set(k, x);
      }
      return [...map.values()].sort((a, b) => a.t - b.t).map((x) => ({ ...x, sub: pluralize(x.n, 'bill') }));
    }
    if (gran === 'week') {
      const weeks = Math.ceil(days / 7);
      return Array.from({ length: weeks }, (_, i) => {
        const end = new Date(today.getTime() - (weeks - 1 - i) * 7 * DAY + DAY);
        const st = new Date(end.getTime() - 7 * DAY);
        const bs = bills.filter((b) => { const t = new Date(b.createdAt); return t >= st && t < end; });
        return { label: fmtShortDay(st), value: bs.reduce((a, b) => a + b.totals.total, 0), sub: pluralize(bs.length, 'bill') };
      });
    }
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(first.getTime() + i * DAY);
      const e = new Date(d.getTime() + DAY);
      const bs = bills.filter((b) => { const t = new Date(b.createdAt); return t >= d && t < e; });
      return { label: days === 1 ? 'Today' : fmtShortDay(d), value: bs.reduce((a, b) => a + b.totals.total, 0), sub: pluralize(bs.length, 'bill') };
    });
  }, [bills, gran, range, start]);

  const hours = useMemo(() => {
    const h = Array.from({ length: 14 }, (_, i) => ({ label: `${(i + 8) % 12 || 12}${i + 8 < 12 ? 'a' : 'p'}`, value: 0 }));
    for (const b of bills) {
      const hr = new Date(b.createdAt).getHours();
      if (hr >= 8 && hr < 22) h[hr - 8].value += 1;
    }
    return h;
  }, [bills]);

  if (!bills.length) return <section className="panel"><EmptyState icon={BarChart3} title="No sales in this period">Pick a wider date range, or complete a bill to see it here.</EmptyState></section>;

  return (
    <>
      <section className="panel kpi-strip" style={{ marginBottom: 16 }}>
        <div className="kpi"><div className="stat-label">Net sales</div><div className="stat-value num">{inr(s.total)}</div><div className="kpi-foot subtle">{pluralize(bills.length, 'bill')}</div></div>
        <div className="kpi"><div className="stat-label">Average bill</div><div className="stat-value num">{inr(s.total / bills.length)}</div><div className="kpi-foot subtle">{num(s.units)} units sold</div></div>
        <div className="kpi"><div className="stat-label">GST collected</div><div className="stat-value num">{inr(s.gst)}</div><div className="kpi-foot subtle">CGST {inr(s.gst / 2)} · SGST {inr(s.gst / 2)}</div></div>
        <div className="kpi"><div className="stat-label">Discounts given</div><div className="stat-value num">{inr(s.disc)}</div><div className="kpi-foot subtle">{s.total ? ((s.disc / (s.total + s.disc)) * 100).toFixed(1) : 0}% of gross</div></div>
      </section>

      <div className="dash-grid">
        <section className="panel span-2">
          <div className="panel-header">
            <h3>Sales trend</h3>
            <Segmented value={gran} onChange={setGran} options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} label="Granularity" />
          </div>
          <div className="panel-body">
            {series.length > 1 ? <AreaChart data={series} height={240} ariaLabel="Sales trend" /> : <BarChart data={series} height={200} ariaLabel="Sales" />}
          </div>
        </section>
        <section className="panel">
          <div className="panel-header"><h3>Payment methods</h3></div>
          <div className="panel-body">
            <Donut data={s.pay} centerLabel="Collected" centerValue={inrCompact(s.total)} />
            <table className="table table-compact table-clean" style={{ marginTop: 12 }}>
              <tbody>
                {s.pay.map((p) => <tr key={p.label}><td>{p.label}</td><td className="num muted">{pluralize(p.n, 'bill')}</td><td className="num strong">{inr(p.value)}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel span-2">
          <div className="panel-header"><h3>Top medicines by revenue</h3></div>
          <div className="panel-body"><RankList items={s.top} format={inrCompact} /></div>
        </section>
        <section className="panel">
          <div className="panel-header"><h3>Busy hours</h3><span className="subtle" style={{ fontSize: 'var(--text-xs)' }}>Bills per hour</span></div>
          <div className="panel-body"><BarChart data={hours} height={170} format={(v) => pluralize(v, 'bill')} color="var(--chart-2)" ariaLabel="Bills by hour of day" /></div>
        </section>
        <section className="panel span-3">
          <div className="panel-header"><h3>GST summary by slab</h3><span className="subtle" style={{ fontSize: 'var(--text-xs)' }}>Prices are GST-inclusive. Tax is worked back from each line.</span></div>
          <table className="table">
            <thead><tr><th>GST rate</th><th className="num">Taxable value</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">Total GST</th></tr></thead>
            <tbody>
              {s.slabs.map((g) => (
                <tr key={g.rate}><td>{g.rate}%</td><td className="num">{inr(g.taxable)}</td><td className="num">{inr(g.gst / 2)}</td><td className="num">{inr(g.gst / 2)}</td><td className="num strong">{inr(g.gst)}</td></tr>
              ))}
              <tr className="row-total"><td>Total</td><td className="num">{inr(s.slabs.reduce((a, g) => a + g.taxable, 0))}</td><td className="num">{inr(s.gst / 2)}</td><td className="num">{inr(s.gst / 2)}</td><td className="num strong">{inr(s.gst)}</td></tr>
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

function BillsTab({ bills, go }) {
  const [q, setQ] = useState('');
  const [method, setMethod] = useState('');
  const [sort, setSort] = useState({ field: 'date', dir: 'desc' });
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = bills;
    if (s) list = list.filter((b) => `${b.invoiceNo} ${b.patientName} ${b.patientMobile} ${b.items.map((i) => i.name).join(' ')}`.toLowerCase().includes(s));
    if (method) list = list.filter((b) => b.payment.method === method);
    return sortBy(list, sort, { date: (b) => b.createdAt, total: (b) => b.totals.total, items: (b) => b.items.length, patient: (b) => b.patientName });
  }, [bills, q, method, sort]);
  const pageRows = rows.slice((page - 1) * 15, page * 15);

  const exportCsv = () => csvDownload(
    [['Invoice', 'Date', 'Patient', 'Mobile', 'Items', 'Qty', 'Taxable', 'GST', 'Discount', 'Total', 'Payment'],
      ...rows.map((b) => [b.invoiceNo, fmtDateTime(b.createdAt), b.patientName, b.patientMobile, b.items.length, b.totals.qty, b.totals.taxable.toFixed(2), b.totals.gst.toFixed(2), b.totals.discount.toFixed(2), b.totals.total.toFixed(2), paymentLabel(b.payment.method)])],
    'medora-bills.csv'
  );

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="input-wrap">
          <Search />
          <input className="input" placeholder="Invoice no., patient, mobile or medicine" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search bills" />
          {q && <span className="input-suffix"><button className="btn btn-ghost btn-icon btn-sm" onClick={() => setQ('')} aria-label="Clear search"><X /></button></span>}
        </div>
        <label className={cx('filter-chip', method && 'active')}>
          Payment
          <select value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }} aria-label="Payment method filter">
            <option value="">All</option>
            {PAYMENT_METHODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <span className="subtle num" style={{ marginLeft: 'auto', fontSize: 'var(--text-xs)' }}>{pluralize(rows.length, 'bill')} · {inr(rows.reduce((a, b) => a + b.totals.total, 0))}</span>
        <button className="btn btn-sm" onClick={exportCsv} disabled={!rows.length}><Download /> CSV</button>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={ReceiptText} title="No bills found">Try another search or a wider date range.</EmptyState>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table interactive">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <SortTh label="Date" field="date" sort={sort} onSort={setSort} />
                  <SortTh label="Patient" field="patient" sort={sort} onSort={setSort} />
                  <SortTh label="Items" field="items" sort={sort} onSort={setSort} className="num" />
                  <th className="desktop-only">Payment</th>
                  <SortTh label="Total" field="total" sort={sort} onSort={setSort} className="num" />
                  <th aria-label="Print" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((b) => (
                  <tr key={b.id} tabIndex={0} onClick={() => go(`reports?tab=bills&bill=${b.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`reports?tab=bills&bill=${b.id}`)}>
                    <td className="mono strong">{b.invoiceNo}</td>
                    <td className="nowrap muted">{fmtDateTime(b.createdAt)}</td>
                    <td>
                      <div className="cell-title">{b.patientName}</div>
                      {b.rx && <div className="cell-sub text-rx">Rx · Dr. {b.rx.doctor.replace(/^Dr\.?\s*/i, '')}</div>}
                    </td>
                    <td className="num">{b.items.length}</td>
                    <td className="desktop-only"><span className="badge">{paymentLabel(b.payment.method)}</span></td>
                    <td className="num strong">{inr(b.totals.total)}</td>
                    <td className="num"><span className="btn btn-ghost btn-icon btn-sm" aria-hidden><Printer /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={15} total={rows.length} onPage={setPage} />
        </>
      )}
    </section>
  );
}

function PatientsTab({ bills, go }) {
  const [sort, setSort] = useState({ field: 'total', dir: 'desc' });
  const rows = useMemo(() => {
    const map = new Map();
    for (const b of bills) {
      const k = b.patientId || 'walkin';
      const x = map.get(k) || { id: b.patientId, name: b.patientId ? b.patientName : 'Walk-in customers', mobile: b.patientMobile, n: 0, total: 0, last: null, items: 0 };
      x.n += 1;
      x.total += b.totals.total;
      x.items += b.totals.qty;
      if (!x.last || b.createdAt > x.last) x.last = b.createdAt;
      map.set(k, x);
    }
    return sortBy([...map.values()], sort, { name: (r) => r.name, n: (r) => r.n, total: (r) => r.total, last: (r) => r.last });
  }, [bills, sort]);
  if (!rows.length) return <section className="panel"><EmptyState icon={Users} title="No patient purchases in this period" /></section>;
  return (
    <section className="panel">
      <div className="panel-header"><h3>Patient purchase history</h3><span className="subtle" style={{ fontSize: 'var(--text-xs)' }}>{pluralize(rows.filter((r) => r.id).length, 'registered patient')} billed in this period</span></div>
      <div className="table-wrap">
        <table className="table interactive">
          <thead><tr><SortTh label="Patient" field="name" sort={sort} onSort={setSort} /><SortTh label="Bills" field="n" sort={sort} onSort={setSort} className="num" /><th className="num">Units</th><SortTh label="Spent" field="total" sort={sort} onSort={setSort} className="num" /><SortTh label="Last bill" field="last" sort={sort} onSort={setSort} /></tr></thead>
          <tbody>
            {rows.slice(0, 50).map((r) => (
              <tr key={r.id || 'walkin'} onClick={() => r.id && go(`patients/${r.id}`)} tabIndex={r.id ? 0 : -1} className={r.id ? '' : 'muted'}>
                <td><div className="cell-title">{r.name}</div>{r.mobile && <div className="cell-sub num">{r.mobile}</div>}</td>
                <td className="num">{r.n}</td>
                <td className="num">{num(r.items)}</td>
                <td className="num strong">{inr(r.total)}</td>
                <td className="muted">{fmtDate(r.last)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function InventoryTab() {
  const { state } = useStore();
  const data = useMemo(() => {
    const cats = new Map();
    let cost = 0;
    let mrp = 0;
    for (const m of state.medicines) {
      const c = stockValue(m, 'purchase');
      const r = stockValue(m, 'mrp');
      cost += c;
      mrp += r;
      const x = cats.get(m.category) || { category: m.category, skus: 0, units: 0, cost: 0, mrp: 0 };
      x.skus += 1;
      x.units += sellableQty(m);
      x.cost += c;
      x.mrp += r;
      cats.set(m.category, x);
    }
    return { cost, mrp, cats: [...cats.values()].sort((a, b) => b.cost - a.cost) };
  }, [state.medicines]);
  return (
    <>
      <section className="panel kpi-strip" style={{ marginBottom: 16 }}>
        <div className="kpi"><div className="stat-label">Stock at purchase rate</div><div className="stat-value num">{inr(data.cost)}</div><div className="kpi-foot subtle">Sellable batches only</div></div>
        <div className="kpi"><div className="stat-label">Stock at MRP</div><div className="stat-value num">{inr(data.mrp)}</div><div className="kpi-foot subtle">Maximum retail value</div></div>
        <div className="kpi"><div className="stat-label">Potential margin</div><div className="stat-value num">{inr(data.mrp - data.cost)}</div><div className="kpi-foot subtle">{data.mrp ? (((data.mrp - data.cost) / data.mrp) * 100).toFixed(1) : 0}% of MRP value</div></div>
      </section>
      <section className="panel">
        <div className="panel-header"><h3>Valuation by category</h3></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Category</th><th className="num">Medicines</th><th className="num">Units</th><th className="num">Purchase value</th><th className="num">MRP value</th><th style={{ width: '22%' }}>Share</th></tr></thead>
            <tbody>
              {data.cats.map((c) => (
                <tr key={c.category}>
                  <td className="cell-title">{c.category}</td>
                  <td className="num">{c.skus}</td>
                  <td className="num">{num(c.units)}</td>
                  <td className="num strong">{inr(c.cost)}</td>
                  <td className="num muted">{inr(c.mrp)}</td>
                  <td><div className="meter"><span style={{ width: `${(c.cost / (data.cats[0]?.cost || 1)) * 100}%` }} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
