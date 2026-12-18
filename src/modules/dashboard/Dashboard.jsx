import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, PackagePlus, Plus, ReceiptText, Sparkles, UserPlus } from 'lucide-react';
import { useStore } from '../../services/store';
import { useAlerts } from '../../hooks/useAlerts';
import { AreaChart, RankList, Sparkline } from '../../components/charts/Charts';
import { EmptyState, Kbd, Segmented } from '../../components/ui/Field';
import { ExpiryBadge, StockBadge } from '../../components/ui/Badges';
import { DAY, cx, fmtExpiry, fmtShortDay, fmtTime, inr, inr0, inrCompact, num, relTime, startOfDay } from '../../utils/format';
import { paymentLabel } from '../../utils/billing';
import { EXPIRY, STOCK, totalQty } from '../../utils/inventory';
import { BillDetails } from '../billing/Invoice';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Kpi({ label, value, unit, delta, deltaLabel, spark, icon: Icon, footer }) {
  const up = delta >= 0;
  return (
    <div className="kpi">
      <div className="stat-label">{Icon && <Icon size={13} />}{label}</div>
      <div className="row-between" style={{ alignItems: 'flex-end' }}>
        <div className="stat-value">{unit && <span className="unit">{unit}</span>}{value}</div>
        {spark && <Sparkline values={spark} />}
      </div>
      <div className="kpi-foot">
        {delta != null && Number.isFinite(delta) ? (
          <span className={cx('delta', up ? 'delta-up' : 'delta-down')}>
            {up ? <ArrowUpRight /> : <ArrowDownRight />}
            {Math.abs(delta).toFixed(0)}%
          </span>
        ) : null}
        <span className="subtle">{deltaLabel || footer}</span>
      </div>
    </div>
  );
}

export default function Dashboard({ go }) {
  const { state } = useStore();
  const alerts = useAlerts();
  const [range, setRange] = useState(14);
  const [alertTab, setAlertTab] = useState('stock');
  const [openBill, setOpenBill] = useState(null);

  const stats = useMemo(() => {
    const today = startOfDay();
    const yest = new Date(today.getTime() - DAY);
    const nowOffset = Date.now() - today.getTime();
    const todays = state.bills.filter((b) => new Date(b.createdAt) >= today);
    const yestSameTime = state.bills.filter((b) => {
      const t = new Date(b.createdAt).getTime();
      return t >= yest.getTime() && t <= yest.getTime() + nowOffset;
    });
    const sum = (arr) => arr.reduce((s, b) => s + b.totals.total, 0);
    const salesToday = sum(todays);
    const salesYest = sum(yestSameTime);
    const patientsToday = new Set(todays.map((b) => b.patientId || `walk-${b.id}`)).size;
    const patientsYest = new Set(yestSameTime.map((b) => b.patientId || `walk-${b.id}`)).size;

    const days = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today.getTime() - i * DAY);
      days.push({ date: d, value: 0, count: 0 });
    }
    for (const b of state.bills) {
      const i = 29 - Math.floor((today.getTime() - startOfDay(b.createdAt).getTime()) / DAY);
      if (i >= 0 && i < 30) {
        days[i].value += b.totals.total;
        days[i].count += 1;
      }
    }
    const pct = (a, b) => (b ? ((a - b) / b) * 100 : null);

    const since = today.getTime() - 29 * DAY;
    const top = new Map();
    for (const b of state.bills) {
      if (new Date(b.createdAt).getTime() < since) continue;
      for (const it of b.items) {
        const cur = top.get(it.medicineId) || { label: it.name, brand: it.brand, qty: 0, revenue: 0 };
        cur.qty += it.qty;
        cur.revenue += it.qty * it.unitPrice * (1 - (it.discountPct || 0) / 100);
        top.set(it.medicineId, cur);
      }
    }
    const topSellers = [...top.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 6).map(([key, v]) => ({ key, label: v.label, value: v.revenue, sub: `${num(v.qty)} sold` }));

    return {
      todays, salesToday, salesYest, patientsToday,
      salesDelta: pct(salesToday, salesYest),
      billsDelta: pct(todays.length, yestSameTime.length),
      patientsDelta: pct(patientsToday, patientsYest),
      days, topSellers,
      skuCount: state.medicines.length,
      units: state.medicines.reduce((s, m) => s + totalQty(m), 0),
      avgBill: todays.length ? salesToday / todays.length : 0,
    };
  }, [state.bills, state.medicines]);

  const chartData = stats.days.slice(-range).map((d) => ({
    label: fmtShortDay(d.date),
    full: d.date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
    value: d.value,
    sub: `${d.count} bills`,
  }));
  const rangeTotal = chartData.reduce((s, d) => s + d.value, 0);
  const recent = state.bills.slice(0, 7);
  const firstName = state.settings.pharmacistName.split(' ')[0];

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="caps" style={{ marginBottom: 6 }}>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1>{greeting()}, {firstName}</h1>
          <p>
            {stats.todays.length
              ? <>You've billed <strong className="num">{inr0(stats.salesToday)}</strong> across {stats.todays.length} bills today.</>
              : "No bills yet today."}
            {alerts.expired.length > 0 && <> {alerts.expired.length} expired {alerts.expired.length === 1 ? 'batch needs' : 'batches need'} to come off the shelf.</>}
          </p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => go('patients?new=1')}><UserPlus /> Add patient</button>
          <button className="btn" onClick={() => go('inventory?new=1')}><PackagePlus /> Add medicine</button>
          <button className="btn btn-primary" onClick={() => go('billing')}><Plus /> New bill <Kbd>F2</Kbd></button>
        </div>
      </div>

      <section className="panel kpi-strip" aria-label="Today at a glance">
        <Kpi label="Today's sales" unit="₹" value={num(Math.round(stats.salesToday))} delta={stats.salesDelta} deltaLabel="vs. same time yesterday" spark={stats.days.slice(-14).map((d) => d.value)} />
        <Kpi label="Bills" value={num(stats.todays.length)} delta={stats.billsDelta} deltaLabel={stats.avgBill ? `Avg ${inr0(stats.avgBill)} per bill` : 'vs. yesterday'} />
        <Kpi label="Patients served" value={num(stats.patientsToday)} delta={stats.patientsDelta} deltaLabel="incl. walk-ins" />
        <Kpi label="Medicines in inventory" value={num(stats.skuCount)} footer={`${num(stats.units)} units across all batches`} />
      </section>

      <div className="grid dash-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h3>Sales overview</h3>
              <div className="panel-sub num">{inr(rangeTotal)} in the last {range} days</div>
            </div>
            <Segmented value={range} onChange={setRange} label="Range" options={[{ value: 7, label: '7D' }, { value: 14, label: '14D' }, { value: 30, label: '30D' }]} />
          </div>
          <div className="panel-body">
            <AreaChart data={chartData} height={230} ariaLabel={`Daily sales for the last ${range} days`} />
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h3>Top sellers</h3>
              <div className="panel-sub">By revenue, last 30 days</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => go('reports')}>Reports <ArrowRight /></button>
          </div>
          <div className="panel-body">
            {stats.topSellers.length ? <RankList items={stats.topSellers} format={inrCompact} /> : <EmptyState small icon={Sparkles} title="No sales yet" />}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h3>Recent transactions</h3>
              <div className="panel-sub">Latest bills across the counter</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => go('reports?tab=bills')}>All bills <ArrowRight /></button>
          </div>
          {recent.length ? (
            <div className="table-wrap">
              <table className="table interactive table-clean">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Patient</th>
                    <th className="desktop-only">Items</th>
                    <th>Payment</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((b) => (
                    <tr key={b.id} onClick={() => setOpenBill(b)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpenBill(b)}>
                      <td>
                        <div className="mono cell-title">{b.invoiceNo.split('/').pop()}</div>
                        <div className="cell-sub">{relTime(b.createdAt)} · {fmtTime(b.createdAt)}</div>
                      </td>
                      <td>
                        <div className="cell-title truncate" style={{ maxWidth: 200 }}>{b.patientName}</div>
                        {b.rx && <div className="cell-sub">Rx · {b.rx.doctor}</div>}
                      </td>
                      <td className="desktop-only muted num">{b.items.length} · {b.items.reduce((s, i) => s + i.qty, 0)} qty</td>
                      <td><span className="badge">{paymentLabel(b.payment.method)}</span></td>
                      <td className="num strong">{inr(b.totals.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={ReceiptText} title="No transactions yet" action={<button className="btn btn-primary" onClick={() => go('billing')}>Start a bill</button>}>
              Completed bills will appear here.
            </EmptyState>
          )}
        </section>

        <section className="panel">
          <div className="panel-header" style={{ paddingBottom: 0 }}>
            <h3>Needs attention</h3>
          </div>
          <div style={{ padding: '10px 16px 0' }}>
            <Segmented
              value={alertTab}
              onChange={setAlertTab}
              label="Alert type"
              options={[
                { value: 'stock', label: 'Low stock', icon: AlertTriangle, count: alerts.low.length + alerts.out.length },
                { value: 'expiry', label: 'Expiry', icon: CalendarClock, count: alerts.expired.length + alerts.expiring.length },
              ]}
            />
          </div>
          <ul className="alert-list">
            {alertTab === 'stock' &&
              [...alerts.out, ...alerts.low].slice(0, 7).map(({ med, qty }) => (
                <li key={med.id}>
                  <button onClick={() => go(`inventory/${med.id}`)}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="truncate strong" style={{ fontWeight: 'var(--weight-medium)' }}>{med.name}</div>
                      <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>
                        <span className="num">{qty}</span> left · reorder at <span className="num">{med.minStock}</span>
                      </div>
                    </div>
                    <StockBadge status={qty <= 0 ? STOCK.OUT : STOCK.LOW} />
                  </button>
                </li>
              ))}
            {alertTab === 'expiry' &&
              [...alerts.expired, ...alerts.expiring].slice(0, 7).map(({ med, batch, days }) => (
                <li key={batch.id}>
                  <button onClick={() => go('expiry')}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="truncate strong" style={{ fontWeight: 'var(--weight-medium)' }}>{med.name}</div>
                      <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>
                        <span className="mono">{batch.batchNo}</span> · <span className="num">{batch.qty}</span> left · exp {fmtExpiry(batch.expDate)}
                      </div>
                    </div>
                    <ExpiryBadge status={days < 0 ? EXPIRY.EXPIRED : EXPIRY.SOON} days={days} />
                  </button>
                </li>
              ))}
            {((alertTab === 'stock' && !alerts.low.length && !alerts.out.length) || (alertTab === 'expiry' && !alerts.expired.length && !alerts.expiring.length)) && (
              <li><EmptyState small icon={Sparkles} title="Nothing to act on">Stock and expiry look healthy.</EmptyState></li>
            )}
          </ul>
          <div className="panel-footer">
            <span>{alertTab === 'stock' ? 'Reorder levels are set per medicine' : `"Soon" means within ${state.settings.expirySoonDays} days`}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => go(alertTab === 'stock' ? 'inventory?stock=low' : 'expiry')}>View all <ArrowRight /></button>
          </div>
        </section>
      </div>
      {openBill && <BillDetails bill={openBill} onClose={() => setOpenBill(null)} go={go} />}
    </div>
  );
}
