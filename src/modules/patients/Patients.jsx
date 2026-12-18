import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Edit3, History, MapPin, Phone, Pill, ReceiptText, Search, ShoppingCart, UserPlus, Users, X } from 'lucide-react';
import { useStore } from '../../services/store';
import { Drawer } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/Field';
import { RxBadge } from '../../components/ui/Badges';
import { Pagination, SortTh, sortBy } from '../../components/ui/Table';
import { fmtDate, fmtDateTime, fmtMobile, initials, inr, num, pluralize, relTime } from '../../utils/format';
import { paymentLabel } from '../../utils/billing';
import { BillDetails } from '../billing/Invoice';
import { PatientFormModal } from './PatientForm';

const PAGE = 14;

export default function Patients({ route, go }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [seg, setSeg] = useState('all');
  const [sort, setSort] = useState({ field: 'last', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (route.query.get('new') === '1') { setAdding(true); go('patients'); }
  }, [route.query, go]);
  useEffect(() => setPage(1), [q, seg]);

  const stats = useMemo(() => {
    const map = new Map();
    for (const b of state.bills) {
      if (!b.patientId) continue;
      const s = map.get(b.patientId) || { count: 0, total: 0, last: null };
      s.count += 1;
      s.total += b.totals.total;
      if (!s.last || b.createdAt > s.last) s.last = b.createdAt;
      map.set(b.patientId, s);
    }
    return map;
  }, [state.bills]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, '');
    const since30 = Date.now() - 30 * 86400000;
    let list = state.patients.map((p) => ({ p, ...(stats.get(p.id) || { count: 0, total: 0, last: null }) }));
    if (s) list = list.filter(({ p }) => p.name.toLowerCase().includes(s) || (digits.length >= 3 && p.mobile.includes(digits)));
    if (seg === 'recent') list = list.filter((r) => r.last && new Date(r.last).getTime() >= since30);
    if (seg === 'allergy') list = list.filter((r) => r.p.allergies);
    if (seg === 'new') list = list.filter((r) => r.count === 0);
    return sortBy(list, sort, {
      name: (r) => r.p.name,
      count: (r) => r.count,
      total: (r) => r.total,
      last: (r) => (r.last ? new Date(r.last).getTime() : 0),
    });
  }, [state.patients, stats, q, seg, sort]);

  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);
  const open = route.id ? state.patients.find((p) => p.id === route.id) : null;
  const totalSpend = [...stats.values()].reduce((s, x) => s + x.total, 0);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Patients</h1>
          <p><span className="num">{num(state.patients.length)}</span> registered · <span className="num">{inr(totalSpend)}</span> lifetime billing</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus /> Add patient</button>
        </div>
      </div>

      <section className="panel">
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Search by name or mobile number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patients" />
            {q && <span className="input-suffix"><button className="btn btn-ghost btn-icon btn-sm" onClick={() => setQ('')} aria-label="Clear search"><X /></button></span>}
          </div>
          <div className="segmented" role="tablist" aria-label="Patient segment">
            {[['all', 'All'], ['recent', 'Visited in 30 days'], ['allergy', 'Allergies noted'], ['new', 'No bills yet']].map(([v, l]) => (
              <button key={v} role="tab" aria-selected={seg === v} onClick={() => setSeg(v)}>{l}</button>
            ))}
          </div>
          <span className="subtle num" style={{ marginLeft: 'auto', fontSize: 'var(--text-xs)' }}>{num(rows.length)} patients</span>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Users} title={q ? `No patient matches “${q}”` : 'No patients here yet'} action={<button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus /> Add patient</button>}>
            Register a patient to keep their bills and medicine history in one place.
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table interactive">
                <thead>
                  <tr>
                    <SortTh label="Patient" field="name" sort={sort} onSort={setSort} />
                    <th className="desktop-only">Mobile</th>
                    <th className="desktop-only">Age · gender</th>
                    <SortTh label="Bills" field="count" sort={sort} onSort={setSort} className="num" />
                    <SortTh label="Total spent" field="total" sort={sort} onSort={setSort} className="num" />
                    <SortTh label="Last visit" field="last" sort={sort} onSort={setSort} />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(({ p, count, total, last }) => (
                    <tr key={p.id} tabIndex={0} onClick={() => go(`patients/${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`patients/${p.id}`)} className={route.id === p.id ? 'is-active' : ''}>
                      <td>
                        <div className="row" style={{ gap: 10 }}>
                          <span className="avatar">{initials(p.name)}</span>
                          <div style={{ minWidth: 0 }}>
                            <div className="row" style={{ gap: 6 }}>
                              <span className="cell-title">{p.name}</span>
                              {p.allergies && <span className="badge badge-danger"><AlertTriangle /> Allergy</span>}
                            </div>
                            <div className="cell-sub mobile-only">{fmtMobile(p.mobile)}</div>
                          </div>
                        </div>
                      </td>
                      <td className="desktop-only num">{fmtMobile(p.mobile)}</td>
                      <td className="desktop-only muted">{p.age ?? '—'} · {p.gender || '—'}</td>
                      <td className="num">{count}</td>
                      <td className="num strong">{inr(total)}</td>
                      <td className="muted">{last ? relTime(last) : 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
          </>
        )}
      </section>

      {open && <PatientDrawer patient={open} route={route} go={go} />}
      {adding && (
        <PatientFormModal
          onClose={() => setAdding(false)}
          onSaved={(p) => go(`patients/${p.id}`)}
        />
      )}
    </div>
  );
}

function PatientDrawer({ patient, route, go }) {
  const { state } = useStore();
  const [tab, setTab] = useState('bills');
  const [editing, setEditing] = useState(false);
  const bills = useMemo(() => state.bills.filter((b) => b.patientId === patient.id), [state.bills, patient.id]);
  const total = bills.reduce((s, b) => s + b.totals.total, 0);
  const billId = route.query.get('bill');
  const openBill = billId ? state.bills.find((b) => b.id === billId) : null;

  const meds = useMemo(() => {
    const map = new Map();
    for (const b of bills) {
      for (const it of b.items) {
        const m = map.get(it.medicineId) || { id: it.medicineId, name: it.name, schedule: it.schedule, qty: 0, times: 0, last: null };
        m.qty += it.qty;
        m.times += 1;
        if (!m.last || b.createdAt > m.last) m.last = b.createdAt;
        map.set(it.medicineId, m);
      }
    }
    return [...map.values()].sort((a, b) => b.times - a.times || (b.last > a.last ? 1 : -1));
  }, [bills]);

  return (
    <Drawer
      width={620}
      onClose={() => go('patients')}
      header={
        <div className="row" style={{ gap: 14 }}>
          <span className="avatar avatar-lg">{initials(patient.name)}</span>
          <div>
            <h2>{patient.name}</h2>
            <div className="subtle row" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
              <span className="row num" style={{ gap: 4 }}><Phone size={13} /> {fmtMobile(patient.mobile)}</span>
              <span>{patient.age ?? '—'} yrs · {patient.gender || '—'}</span>
            </div>
          </div>
        </div>
      }
      footer={
        <>
          <button className="btn" style={{ marginRight: 'auto' }} onClick={() => setEditing(true)}><Edit3 /> Edit</button>
          <button className="btn btn-primary" onClick={() => go(`billing?patient=${patient.id}`)}><ShoppingCart /> New bill for {patient.name.split(' ')[0]}</button>
        </>
      }
    >
      {patient.allergies && (
        <div className="callout callout-danger" style={{ marginBottom: 16 }}>
          <AlertTriangle />
          <div><strong>Allergy:</strong> {patient.allergies}. Check before dispensing.</div>
        </div>
      )}
      <div className="med-stats">
        <div><div className="stat-label">Bills</div><div className="stat-value num">{bills.length}</div></div>
        <div><div className="stat-label">Total spent</div><div className="stat-value num">{inr(total)}</div></div>
        <div><div className="stat-label">Last visit</div><div className="stat-value" style={{ fontSize: 'var(--text-lg)' }}>{bills[0] ? fmtDate(bills[0].createdAt) : '—'}</div></div>
      </div>
      {patient.address && <div className="subtle row" style={{ gap: 6, marginTop: 14 }}><MapPin size={13} /> {patient.address}</div>}

      <div className="tabs" role="tablist" style={{ marginTop: 18 }}>
        <button role="tab" aria-selected={tab === 'bills'} onClick={() => setTab('bills')}>Billing history ({bills.length})</button>
        <button role="tab" aria-selected={tab === 'meds'} onClick={() => setTab('meds')}>Medicines bought ({meds.length})</button>
      </div>

      {tab === 'bills' && (
        <div style={{ marginTop: 14 }}>
          {bills.length === 0 ? (
            <EmptyState small icon={ReceiptText} title="No bills yet" action={<button className="btn btn-primary" onClick={() => go(`billing?patient=${patient.id}`)}><ShoppingCart /> Start a bill</button>}>
              Bills made for {patient.name.split(' ')[0]} will show here.
            </EmptyState>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {bills.map((b) => (
                <button key={b.id} className="history-card" onClick={() => go(`patients/${patient.id}?bill=${b.id}`)}>
                  <div className="row-between">
                    <span className="mono strong">{b.invoiceNo}</span>
                    <span className="num strong">{inr(b.totals.total)}</span>
                  </div>
                  <div className="row-between subtle" style={{ fontSize: 'var(--text-xs)', marginTop: 2 }}>
                    <span>{fmtDateTime(b.createdAt)}</span>
                    <span>{paymentLabel(b.payment.method)} · {pluralize(b.items.length, 'item')}</span>
                  </div>
                  <div className="history-items">
                    {b.items.map((it) => <span key={it.batchId + it.medicineId}>{it.name} × {it.qty}</span>)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'meds' && (
        <div style={{ marginTop: 14 }}>
          {meds.length === 0 ? (
            <EmptyState small icon={Pill} title="No medicines bought yet" />
          ) : (
            <table className="table table-compact">
              <thead><tr><th>Medicine</th><th className="num">Times</th><th className="num">Total qty</th><th>Last bought</th></tr></thead>
              <tbody>
                {meds.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        {state.medicines.some((x) => x.id === m.id) ? <a href={`#/inventory/${m.id}`}>{m.name}</a> : m.name}
                        <RxBadge schedule={m.schedule} />
                      </div>
                    </td>
                    <td className="num">{m.times}</td>
                    <td className="num">{m.qty}</td>
                    <td className="muted">{relTime(m.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <div className="subtle row" style={{ gap: 6, marginTop: 18, fontSize: 'var(--text-xs)' }}>
        <History size={12} /> Registered {fmtDate(patient.createdAt)}
      </div>

      {editing && <PatientFormModal initial={patient} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      {openBill && <BillDetails bill={openBill} onClose={() => go(`patients/${patient.id}`)} go={go} />}
    </Drawer>
  );
}

