import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Ban, Boxes, Download, Edit3, Factory, PackageOpen, PackagePlus, Pill, Scale, Search, SlidersHorizontal, Sparkles, Trash2, Truck, X } from 'lucide-react';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';
import { ConfirmDialog, Drawer } from '../../components/ui/Modal';
import { EmptyState, Kbd } from '../../components/ui/Field';
import { ColdBadge, ExpiryBadge, RxBadge, StockBadge } from '../../components/ui/Badges';
import { Pagination, SortTh, sortBy } from '../../components/ui/Table';
import { CATEGORIES, FORMS } from '../../constants/medicine';
import { cx, fmtDate, fmtDateTime, fmtExpiry, inr, num } from '../../utils/format';
import {
  EXPIRY, STOCK, daysToExpiry, displayPrice, expiryStatus, fefoBatch, medExpiryStatus, nearestExpiry, requiresRx, sellableQty, stockStatus, stockValue, totalQty,
} from '../../utils/inventory';
import { AdjustBatchModal, MedicineFormModal, ReceiveStockModal } from './InventoryForms';

const PAGE = 12;

function downloadCsv(rows, name) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Inventory({ route, go }) {
  const { state } = useStore();
  const soon = state.settings.expirySoonDays;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [form, setForm] = useState('');
  const [stock, setStock] = useState(route.query.get('stock') || '');
  const [exp, setExp] = useState('');
  const [rx, setRx] = useState('');
  const [sort, setSort] = useState({ field: 'name', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [receiving, setReceiving] = useState(null);

  useEffect(() => setPage(1), [q, cat, form, stock, exp, rx]);
  useEffect(() => {
    const qy = route.query;
    if (qy.get('stock')) setStock(qy.get('stock'));
    if (qy.get('new') === '1' || qy.get('receive') === '1') {
      if (qy.get('new') === '1') setAdding(true);
      if (qy.get('receive') === '1') setReceiving(true);
      go(route.id ? `inventory/${route.id}` : 'inventory');
    }
  }, [route.query, route.id, go]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = state.medicines.map((m) => ({
      m,
      qty: sellableQty(m),
      total: totalQty(m),
      st: stockStatus(m),
      es: medExpiryStatus(m, soon),
      nearest: nearestExpiry(m),
      price: displayPrice(m),
      value: stockValue(m),
    }));
    if (s) list = list.filter(({ m }) => `${m.name} ${m.brand} ${m.generic} ${m.manufacturer} ${m.barcode} ${m.batches.map((b) => b.batchNo).join(' ')}`.toLowerCase().includes(s));
    if (cat) list = list.filter(({ m }) => m.category === cat);
    if (form) list = list.filter(({ m }) => m.form === form);
    if (stock === 'low') list = list.filter((r) => r.st === STOCK.LOW || r.st === STOCK.OUT);
    else if (stock) list = list.filter((r) => r.st === stock);
    if (exp) list = list.filter((r) => r.es === exp);
    if (rx === 'rx') list = list.filter(({ m }) => requiresRx(m));
    if (rx === 'otc') list = list.filter(({ m }) => !requiresRx(m));
    return sortBy(list, sort, {
      name: (r) => r.m.name,
      category: (r) => r.m.category,
      qty: (r) => r.qty,
      nearest: (r) => (r.nearest ? new Date(r.nearest).getTime() : Infinity),
      price: (r) => r.price,
      value: (r) => r.value,
    });
  }, [state.medicines, q, cat, form, stock, exp, rx, sort, soon]);

  const summary = useMemo(() => {
    const all = state.medicines;
    return {
      skus: all.length,
      value: all.reduce((s, m) => s + stockValue(m), 0),
      low: all.filter((m) => stockStatus(m) === STOCK.LOW).length,
      out: all.filter((m) => stockStatus(m) === STOCK.OUT).length,
    };
  }, [state.medicines]);

  const filtersOn = cat || form || stock || exp || rx || q;
  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);
  const openMed = route.id ? state.medicines.find((m) => m.id === route.id) : null;

  const exportCsv = () => {
    downloadCsv(
      [['Medicine', 'Brand', 'Composition', 'Category', 'Form', 'Strength', 'Schedule', 'GST %', 'Batch', 'Mfg', 'Expiry', 'Qty', 'Purchase', 'Selling', 'MRP'],
        ...state.medicines.flatMap((m) => m.batches.map((b) => [m.name, m.brand, m.generic, m.category, m.form, m.strength, m.schedule, m.gstRate, b.batchNo, fmtExpiry(b.mfgDate), fmtExpiry(b.expDate), b.qty, b.purchasePrice, b.sellingPrice, b.mrp]))],
      'medora-inventory.csv'
    );
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Medicine inventory</h1>
          <p>
            <span className="num">{num(summary.skus)}</span> medicines · stock worth <strong className="num">{inr(summary.value)}</strong> at purchase rate
          </p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={exportCsv}><Download /> Export</button>
          <button className="btn" onClick={() => setReceiving(true)}><Truck /> Receive stock</button>
          <button className="btn btn-primary" onClick={() => setAdding(true)}><PackagePlus /> Add medicine</button>
        </div>
      </div>

      <div className="quick-filters">
        {[
          ['', 'All medicines', summary.skus],
          ['in', 'In stock', summary.skus - summary.low - summary.out],
          ['low', 'Needs reorder', summary.low + summary.out],
          ['out', 'Out of stock', summary.out],
        ].map(([v, l, c]) => (
          <button key={v || 'all'} className={cx('qf', stock === v && 'is-active')} onClick={() => setStock(v)}>
            <span>{l}</span>
            <span className="num">{c}</span>
          </button>
        ))}
      </div>

      <section className="panel">
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input className="input" placeholder="Search name, brand, salt, batch or barcode" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search inventory" />
            {q && <span className="input-suffix"><button className="btn btn-ghost btn-icon btn-sm" onClick={() => setQ('')} aria-label="Clear search"><X /></button></span>}
          </div>
          <span className="subtle row" style={{ gap: 4, fontSize: 'var(--text-xs)' }}><SlidersHorizontal size={13} /></span>
          <label className={cx('filter-chip', cat && 'active')}>
            Category
            <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category filter">
              <option value="">All</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={cx('filter-chip', form && 'active')}>
            Form
            <select value={form} onChange={(e) => setForm(e.target.value)} aria-label="Dosage form filter">
              <option value="">All</option>
              {FORMS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={cx('filter-chip', exp && 'active')}>
            Expiry
            <select value={exp} onChange={(e) => setExp(e.target.value)} aria-label="Expiry filter">
              <option value="">Any</option>
              <option value={EXPIRY.EXPIRED}>Has expired stock</option>
              <option value={EXPIRY.SOON}>Expiring soon</option>
              <option value={EXPIRY.SAFE}>Safe</option>
            </select>
          </label>
          <label className={cx('filter-chip', rx && 'active')}>
            Type
            <select value={rx} onChange={(e) => setRx(e.target.value)} aria-label="Prescription filter">
              <option value="">All</option>
              <option value="rx">Prescription</option>
              <option value="otc">OTC</option>
            </select>
          </label>
          {filtersOn && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); setCat(''); setForm(''); setStock(''); setExp(''); setRx(''); }}>
              Reset
            </button>
          )}
          <span className="subtle num" style={{ marginLeft: 'auto', fontSize: 'var(--text-xs)' }}>{num(rows.length)} results</span>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={PackageOpen} title="No medicines match these filters" action={<button className="btn" onClick={() => { setQ(''); setCat(''); setForm(''); setStock(''); setExp(''); setRx(''); }}>Clear filters</button>}>
            Try a shorter search, or reset the filters to see the full inventory.
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table interactive">
                <thead>
                  <tr>
                    <SortTh label="Medicine" field="name" sort={sort} onSort={setSort} />
                    <SortTh label="Category" field="category" sort={sort} onSort={setSort} className="desktop-only" />
                    <th>Batches</th>
                    <SortTh label="Stock" field="qty" sort={sort} onSort={setSort} className="num" />
                    <th>Status</th>
                    <SortTh label="Nearest expiry" field="nearest" sort={sort} onSort={setSort} />
                    <SortTh label="Price" field="price" sort={sort} onSort={setSort} className="num" />
                    <SortTh label="Stock value" field="value" sort={sort} onSort={setSort} className="num desktop-only" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(({ m, qty, total, st, es, nearest, price, value }) => {
                    const nb = m.batches.find((b) => b.expDate === nearest);
                    return (
                      <tr key={m.id} onClick={() => go(`inventory/${m.id}`)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go(`inventory/${m.id}`)} className={route.id === m.id ? 'is-active' : ''}>
                        <td>
                          <div className="row" style={{ gap: 10 }}>
                            <span className={cx('med-icon', `form-${m.form.toLowerCase()}`)}><Pill size={14} /></span>
                            <div style={{ minWidth: 0 }}>
                              <div className="row" style={{ gap: 6 }}>
                                <span className="cell-title truncate" style={{ maxWidth: 260 }}>{m.name}</span>
                                <RxBadge schedule={m.schedule} />
                                {m.coldChain && <ColdBadge />}
                              </div>
                              <div className="cell-sub truncate" style={{ maxWidth: 320 }}>{m.brand} · {m.generic}</div>
                            </div>
                          </div>
                        </td>
                        <td className="desktop-only">
                          <div>{m.category}</div>
                          <div className="cell-sub">{m.form} · {m.strength}</div>
                        </td>
                        <td>
                          <div className="batch-dots" aria-label={`${m.batches.length} batches`}>
                            {m.batches.slice(0, 5).map((b) => {
                              const s = b.qty <= 0 ? 'empty' : expiryStatus(b, soon);
                              return <span key={b.id} className={cx('bd', `bd-${s}`)} title={`${b.batchNo} · ${b.qty} · exp ${fmtExpiry(b.expDate)}`} />;
                            })}
                            <span className="subtle num" style={{ fontSize: 'var(--text-xs)', marginLeft: 4 }}>{m.batches.length}</span>
                          </div>
                        </td>
                        <td className="num">
                          <div className="strong">{num(qty)}</div>
                          <div className="cell-sub">{total !== qty ? `${total - qty} blocked · ` : ''}min {m.minStock}</div>
                        </td>
                        <td><StockBadge status={st} /></td>
                        <td>
                          {nearest ? (
                            <div className="row" style={{ gap: 8 }}>
                              <span className="num">{fmtExpiry(nearest)}</span>
                              {es !== EXPIRY.SAFE && <ExpiryBadge status={nb && daysToExpiry(nb) < 0 ? EXPIRY.EXPIRED : EXPIRY.SOON} />}
                            </div>
                          ) : <span className="subtle">—</span>}
                        </td>
                        <td className="num">
                          <div>{inr(price)}</div>
                          <div className="cell-sub">per {m.unit}</div>
                        </td>
                        <td className="num desktop-only muted">{inr(value)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
          </>
        )}
      </section>

      {openMed && <MedicineDrawer med={openMed} onClose={() => go('inventory')} go={go} onReceive={() => setReceiving(openMed.id)} />}
      {adding && <MedicineFormModal onClose={() => setAdding(false)} onSaved={(id) => go(`inventory/${id}`)} />}
      {receiving && <ReceiveStockModal medicineId={typeof receiving === 'string' ? receiving : null} onClose={() => setReceiving(null)} />}
    </div>
  );
}

function MedicineDrawer({ med, onClose, go, onReceive }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const soon = state.settings.expirySoonDays;
  const [tab, setTab] = useState('batches');
  const [editing, setEditing] = useState(false);
  const [adjust, setAdjust] = useState(null);
  const [writeOff, setWriteOff] = useState(null);
  const [del, setDel] = useState(false);

  const fefo = fefoBatch(med);
  const qty = sellableQty(med);
  const st = stockStatus(med);
  const supplier = state.suppliers.find((s) => s.id === med.supplierId);
  const movements = useMemo(() => state.movements.filter((x) => x.medicineId === med.id).slice(0, 40), [state.movements, med.id]);
  const batchNo = (id) => med.batches.find((b) => b.id === id)?.batchNo || '—';
  const sold30 = useMemo(() => {
    const since = Date.now() - 30 * 86400000;
    return state.movements.filter((x) => x.medicineId === med.id && x.type === 'sale' && new Date(x.at).getTime() >= since).reduce((s, x) => s - x.qty, 0);
  }, [state.movements, med.id]);
  const daysCover = sold30 > 0 ? Math.floor(qty / (sold30 / 30)) : null;
  const batches = [...med.batches].sort((a, b) => new Date(a.expDate) - new Date(b.expDate));

  return (
    <Drawer
      onClose={onClose}
      header={
        <div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h2>{med.name}</h2>
            <RxBadge schedule={med.schedule} withLabel />
            {med.coldChain && <ColdBadge />}
            <StockBadge status={st} />
          </div>
          <div className="subtle" style={{ marginTop: 4 }}>{med.brand} · {med.generic}</div>
        </div>
      }
      footer={
        <>
          <button className="btn btn-danger-ghost" style={{ marginRight: 'auto' }} onClick={() => setDel(true)}><Trash2 /> Delete</button>
          <button className="btn" onClick={() => setEditing(true)}><Edit3 /> Edit details</button>
          <button className="btn btn-primary" onClick={onReceive}><Truck /> Receive stock</button>
        </>
      }
    >
      <div className="med-stats">
        <div>
          <div className="stat-label">Sellable stock</div>
          <div className="stat-value num">{num(qty)}<span className="unit" style={{ marginLeft: 4 }}>{med.unit}s</span></div>
          <div className="meter" style={{ marginTop: 8 }}><span className={cx(st === STOCK.LOW && 'warn', st === STOCK.OUT && 'danger')} style={{ width: `${Math.min(100, (qty / Math.max(1, med.minStock * 3)) * 100)}%`, background: st === STOCK.OUT ? 'var(--danger)' : st === STOCK.LOW ? 'var(--warning)' : undefined }} /></div>
          <div className="subtle" style={{ fontSize: 'var(--text-xs)', marginTop: 4 }}>Reorder at {med.minStock}</div>
        </div>
        <div>
          <div className="stat-label">Sold, last 30 days</div>
          <div className="stat-value num">{num(sold30)}</div>
          <div className="subtle" style={{ fontSize: 'var(--text-xs)', marginTop: 4 }}>{daysCover != null ? `About ${daysCover} days of cover` : 'No recent sales'}</div>
        </div>
        <div>
          <div className="stat-label">Next to sell (FEFO)</div>
          {fefo ? (
            <>
              <div className="stat-value mono" style={{ fontSize: 'var(--text-xl)' }}>{fefo.batchNo}</div>
              <div className="subtle" style={{ fontSize: 'var(--text-xs)', marginTop: 4 }}>Exp {fmtExpiry(fefo.expDate)} · {inr(fefo.sellingPrice)}</div>
            </>
          ) : <div className="stat-value subtle" style={{ fontSize: 'var(--text-lg)' }}>None sellable</div>}
        </div>
      </div>

      <div className="tabs" role="tablist" style={{ marginTop: 20 }}>
        {[['batches', `Batches (${med.batches.length})`], ['details', 'Details'], ['movement', 'Stock movement']].map(([v, l]) => (
          <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}>{l}</button>
        ))}
      </div>

      {tab === 'batches' && (
        <div style={{ marginTop: 14 }}>
          {batches.length === 0 ? (
            <EmptyState small icon={Boxes} title="No batches yet" action={<button className="btn btn-primary" onClick={onReceive}><Truck /> Receive stock</button>}>
              Receive a delivery to make this medicine sellable.
            </EmptyState>
          ) : (
            <div className="batch-list">
              {batches.map((b) => {
                const d = daysToExpiry(b);
                const es = expiryStatus(b, soon);
                const isFefo = fefo?.id === b.id;
                const sup = state.suppliers.find((s) => s.id === b.supplierId);
                return (
                  <div key={b.id} className={cx('batch-card', b.qty <= 0 && 'is-empty', es === EXPIRY.EXPIRED && b.qty > 0 && 'is-expired')}>
                    <div className="batch-card-head">
                      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <span className="mono strong" style={{ fontSize: 'var(--text-md)' }}>{b.batchNo}</span>
                        {isFefo && <span className="badge badge-brand"><Sparkles /> Sell first</span>}
                        {b.qty <= 0 ? <span className="badge">Empty</span> : <ExpiryBadge status={es} days={es === EXPIRY.SAFE ? null : d} />}
                      </div>
                      <div className="row" style={{ gap: 4 }}>
                        {es === EXPIRY.EXPIRED && b.qty > 0 && (
                          <button className="btn btn-sm btn-danger-ghost" onClick={() => setWriteOff(b)}><Ban /> Write off</button>
                        )}
                        <button className="btn btn-sm btn-ghost" onClick={() => setAdjust(b)}><Scale /> Adjust</button>
                      </div>
                    </div>
                    <div className="batch-card-grid">
                      <div><dt>Quantity</dt><dd className="num">{num(b.qty)} {med.unit}s</dd></div>
                      <div><dt>Mfg → Expiry</dt><dd className="num">{fmtExpiry(b.mfgDate)} → {fmtExpiry(b.expDate)}</dd></div>
                      <div><dt>Purchase / Selling / MRP</dt><dd className="num">{inr(b.purchasePrice)} / {inr(b.sellingPrice)} / {inr(b.mrp)}</dd></div>
                      <div><dt>Supplier</dt><dd className="truncate">{sup?.name || '—'}</dd></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'details' && (
        <dl className="dl" style={{ marginTop: 18 }}>
          <div><dt>Brand</dt><dd>{med.brand}</dd></div>
          <div><dt>Generic / composition</dt><dd>{med.generic}</dd></div>
          <div><dt>Category</dt><dd>{med.category}</dd></div>
          <div><dt>Dosage form</dt><dd>{med.form}</dd></div>
          <div><dt>Strength</dt><dd>{med.strength}</dd></div>
          <div><dt>Pack</dt><dd>{med.pack} per {med.unit}</dd></div>
          <div><dt><Factory size={11} /> Manufacturer</dt><dd>{med.manufacturer || '—'}</dd></div>
          <div><dt>Schedule</dt><dd>{med.schedule === 'OTC' ? 'OTC · no prescription needed' : `Schedule ${med.schedule} · prescription required`}</dd></div>
          <div><dt>GST</dt><dd>{med.gstRate}% · HSN <span className="mono">{med.hsn}</span></dd></div>
          <div><dt>Barcode</dt><dd className="mono">{med.barcode || '—'}</dd></div>
          <div><dt>Reorder level</dt><dd>{med.minStock} {med.unit}s</dd></div>
          <div>
            <dt>Default supplier</dt>
            <dd>{supplier ? <a href="#/suppliers" onClick={() => go('suppliers')}>{supplier.name}</a> : '—'}</dd>
          </div>
          <div><dt>Added</dt><dd>{fmtDate(med.createdAt)}</dd></div>
        </dl>
      )}

      {tab === 'movement' && (
        <div className="panel" style={{ marginTop: 14, boxShadow: 'none' }}>
          {movements.length === 0 ? (
            <EmptyState small icon={Boxes} title="No stock movement yet" />
          ) : (
            <table className="table table-compact">
              <thead><tr><th>When</th><th>Type</th><th>Batch</th><th className="num">Qty</th></tr></thead>
              <tbody>
                {movements.map((mv) => (
                  <tr key={mv.id}>
                    <td className="nowrap">{fmtDateTime(mv.at)}</td>
                    <td>
                      <span className="row" style={{ gap: 6 }}>
                        {mv.qty > 0 ? <ArrowDownLeft size={13} className="text-success" /> : <ArrowUpRight size={13} className="text-danger" />}
                        {mv.type === 'sale' ? 'Sold' : mv.type === 'purchase' ? 'Received' : mv.type === 'writeoff' ? 'Written off' : `Adjusted${mv.reason ? ` · ${mv.reason}` : ''}`}
                      </span>
                    </td>
                    <td className="mono">{batchNo(mv.batchId)}</td>
                    <td className={cx('num strong', mv.qty > 0 ? 'text-success' : '')}>{mv.qty > 0 ? `+${mv.qty}` : mv.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {editing && <MedicineFormModal initial={med} onClose={() => setEditing(false)} />}
      {adjust && <AdjustBatchModal med={med} batch={adjust} onClose={() => setAdjust(null)} />}
      {writeOff && (
        <ConfirmDialog
          title={`Write off batch ${writeOff.batchNo}?`}
          description={`${writeOff.qty} expired ${med.unit}s worth ${inr(writeOff.qty * writeOff.purchasePrice)} at purchase rate will be removed from stock. Keep the packs aside for return or disposal as per your supplier's policy.`}
          confirmLabel="Write off"
          danger
          onClose={() => setWriteOff(null)}
          onConfirm={() => { actions.adjustBatch(med.id, writeOff.id, 0, 'Expired', 'writeoff'); toast.success('Batch written off', `${writeOff.batchNo} removed from stock.`); setWriteOff(null); }}
        />
      )}
      {del && (
        <ConfirmDialog
          title={`Delete ${med.name}?`}
          description={totalQty(med) > 0 ? `This medicine still has ${totalQty(med)} ${med.unit}s in stock. Deleting removes it and all its batches from inventory. Past bills keep their records.` : 'It will be removed from inventory. Past bills keep their records.'}
          confirmLabel="Delete medicine"
          danger
          onClose={() => setDel(false)}
          onConfirm={() => { actions.deleteMedicine(med.id); toast.success('Medicine deleted', med.name); setDel(false); onClose(); }}
        />
      )}
      <span hidden><Kbd /></span>
    </Drawer>
  );
}
