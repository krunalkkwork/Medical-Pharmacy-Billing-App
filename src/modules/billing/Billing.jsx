import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Banknote, CircleDollarSign, CreditCard, FileCheck2, Info, Minus, Plus, ReceiptText, ShieldAlert, ShieldCheck,
  Smartphone, Sparkles, Trash2, Wallet, X,
} from 'lucide-react';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';
import { useHotkeys, modKey } from '../../hooks/useHotkeys';
import { ConfirmDialog } from '../../components/ui/Modal';
import { EmptyState, Field, Kbd } from '../../components/ui/Field';
import { RxBadge } from '../../components/ui/Badges';
import { cx, fmtExpiry, inr, inrParts, isoDate, num } from '../../utils/format';
import { PAYMENT_METHODS, billTotals, formatInvoiceNo, lineAmounts } from '../../utils/billing';
import { daysToExpiry, fefoSort, requiresRx, sellableBatches } from '../../utils/inventory';
import { PatientPicker } from './PatientPicker';
import { BatchPicker, MedicineSearch, cartUsage } from './MedicineSearch';
import { BillDetails } from './Invoice';
import { PatientFormModal } from '../patients/PatientForm';
import { readStore, writeStore } from '../../utils/storage';

const DRAFT_KEY = 'medora:draft';
const PAY_ICONS = { cash: Banknote, upi: Smartphone, debit: CreditCard, credit: CreditCard, other: Wallet };
const emptyDraft = (disc = 0) => ({ patient: null, lines: [], extraDiscountPct: disc, payment: { method: 'upi', reference: '', tendered: '', note: '' }, rx: { verified: false, doctor: '', regNo: '', rxDate: isoDate(new Date()), notes: '' } });

function loadDraft(disc) {
  try {
    const d = JSON.parse(readStore(DRAFT_KEY, 'session'));
    if (d && Array.isArray(d.lines)) return { ...emptyDraft(disc), ...d };
  } catch { /* ignore */ }
  return emptyDraft(disc);
}

let keySeq = 0;
const lineKey = () => `l${Date.now().toString(36)}${(keySeq++).toString(36)}`;

function makeLine(med, batch, qty, fefoId) {
  return {
    key: lineKey(),
    medicineId: med.id, name: med.name, brand: med.brand, strength: med.strength, form: med.form, unit: med.unit,
    schedule: med.schedule, gstRate: med.gstRate, hsn: med.hsn,
    batchId: batch.id, batchNo: batch.batchNo, expDate: batch.expDate,
    qty, unitPrice: batch.sellingPrice, mrp: batch.mrp, discountPct: 0,
    manual: fefoId ? batch.id !== fefoId : false,
  };
}

/** Pure: add qty of a medicine to lines by FEFO, splitting across batches. */
function planAdd(lines, med, qty) {
  const used = cartUsage(lines);
  const batches = fefoSort(sellableBatches(med));
  const fefoId = batches[0]?.id;
  let remaining = qty;
  let next = [...lines];
  let lastKey = null;
  for (const b of batches) {
    if (remaining <= 0) break;
    const free = b.qty - (used.get(b.id) || 0);
    if (free <= 0) continue;
    const take = Math.min(free, remaining);
    const existing = next.find((l) => l.batchId === b.id);
    if (existing) {
      next = next.map((l) => (l === existing ? { ...l, qty: l.qty + take } : l));
      lastKey = existing.key;
    } else {
      const nl = makeLine(med, b, take, fefoId);
      next.push(nl);
      lastKey = nl.key;
    }
    remaining -= take;
  }
  return { lines: next, lastKey, added: qty - remaining };
}

export default function Billing({ go, route }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const [draft, setDraft] = useState(() => {
    const d = loadDraft(Number(state.settings.defaultDiscountPct) || 0);
    const pid = route?.query.get('patient');
    const p = pid && state.patients.find((x) => x.id === pid);
    return p ? { ...d, patient: p } : d;
  });
  const [batchFor, setBatchFor] = useState(null);
  const [newPatient, setNewPatient] = useState(null);
  const [done, setDone] = useState(null);
  const [viewBill, setViewBill] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [flash, setFlash] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const searchRef = useRef(null);
  const patientRef = useRef(null);
  const tenderRef = useRef(null);

  useEffect(() => {
    writeStore(DRAFT_KEY, JSON.stringify(draft), 'session');
  }, [draft]);
  useEffect(() => {
    setTimeout(() => searchRef.current?.focus(), 50);
  }, []);
  useEffect(() => setSubmitError(''), [draft]);

  const medById = useMemo(() => new Map(state.medicines.map((m) => [m.id, m])), [state.medicines]);
  const totals = useMemo(() => billTotals(draft.lines, draft.extraDiscountPct), [draft.lines, draft.extraDiscountPct]);
  const rxNeeded = draft.lines.some((l) => requiresRx({ schedule: l.schedule }));
  const h1 = draft.lines.some((l) => l.schedule === 'H1' || l.schedule === 'X');
  const nextInvoice = formatInvoiceNo(state.settings.invoicePrefix, state.settings.nextInvoiceSeq);

  // Live validation of every line against current stock.
  const lineErrors = useMemo(() => {
    const errs = {};
    const used = cartUsage(draft.lines);
    for (const l of draft.lines) {
      const b = medById.get(l.medicineId)?.batches.find((x) => x.id === l.batchId);
      if (!b) errs[l.key] = 'Batch removed from inventory';
      else if (daysToExpiry(b) < 0) errs[l.key] = 'Batch has expired';
      else if (used.get(b.id) > b.qty) errs[l.key] = `Only ${b.qty} in stock`;
      else if (!(l.qty > 0)) errs[l.key] = 'Enter a quantity';
    }
    return errs;
  }, [draft.lines, medById]);

  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const updateLine = (key, patch) => setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const removeLine = (key) => setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.key !== key) }));

  /** Add a medicine using FEFO, splitting across batches if one runs short. */
  const addMedicine = (med, qty = 1) => {
    const res = planAdd(draft.lines, med, qty);
    if (!res.added) {
      toast.error(`${med.name} can't be added`, 'No sellable stock left (out of stock, expired, or already in the bill).');
      return false;
    }
    setDraft((d) => ({ ...d, lines: res.lines }));
    setFlash(res.lastKey);
    if (res.added < qty) toast.warning('Not enough stock', `Added ${res.added} of ${qty}. Only that much is sellable.`);
    if (requiresRx(med) && !draft.patient) toast.info('Prescription medicine', 'Select the patient and verify the prescription before payment.');
    return true;
  };

  const addFromBatch = (med, batch, qty) => {
    const fefoId = fefoSort(sellableBatches(med))[0]?.id;
    setDraft((d) => {
      const existing = d.lines.find((l) => l.batchId === batch.id);
      if (existing) return { ...d, lines: d.lines.map((l) => (l === existing ? { ...l, qty: l.qty + qty } : l)) };
      const nl = makeLine(med, batch, qty, fefoId);
      setFlash(nl.key);
      return { ...d, lines: [...d.lines, nl] };
    });
    setBatchFor(null);
    setTimeout(() => searchRef.current?.focus(), 30);
  };

  const changeBatch = (line, batchId) => {
    const med = medById.get(line.medicineId);
    const b = med.batches.find((x) => x.id === batchId);
    const fefoId = fefoSort(sellableBatches(med))[0]?.id;
    const dup = draft.lines.find((l) => l.batchId === batchId && l.key !== line.key);
    if (dup) {
      setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.key !== line.key).map((l) => (l.key === dup.key ? { ...l, qty: l.qty + line.qty } : l)) }));
      toast.info('Merged with existing line', `Batch ${b.batchNo} was already in the bill.`);
      return;
    }
    updateLine(line.key, { batchId: b.id, batchNo: b.batchNo, expDate: b.expDate, unitPrice: b.sellingPrice, mrp: b.mrp, manual: b.id !== fefoId });
  };

  const repeatBill = (bill) => {
    let lines = draft.lines;
    const missing = [];
    for (const it of bill.items) {
      const med = medById.get(it.medicineId);
      const res = med ? planAdd(lines, med, it.qty) : { added: 0 };
      if (res.added) lines = res.lines;
      else missing.push(it.name);
    }
    setDraft((d) => ({ ...d, lines }));
    const added = bill.items.length - missing.length;
    if (missing.length) toast.warning(`${added} of ${bill.items.length} medicines added`, `Not available: ${missing.join(', ')}`);
    else toast.success('Previous medicines added', 'Batches were picked by FEFO. Check them against today’s prescription.');
  };

  const complete = () => {
    if (Object.keys(lineErrors).length) {
      setSubmitError('Fix the highlighted lines first.');
      return;
    }
    const p = draft.payment;
    if (p.method === 'cash' && p.tendered !== '' && Number(p.tendered) < totals.total) {
      setSubmitError(`Cash received is less than ${inr(totals.total)}.`);
      tenderRef.current?.focus();
      return;
    }
    if (p.method === 'other' && !p.note.trim()) {
      setSubmitError('Describe the payment method (e.g. store credit, cheque).');
      return;
    }
    const res = actions.completeBill({
      ...draft,
      payment: { method: p.method, reference: p.method === 'other' ? p.note.trim() : p.reference.trim(), tendered: p.method === 'cash' ? Number(p.tendered) || totals.total : totals.total },
      rx: { ...draft.rx },
    });
    if (!res.ok) {
      setSubmitError(res.error);
      toast.error('Bill not completed', res.error);
      return;
    }
    setDone(res.bill);
    setDraft(emptyDraft(Number(state.settings.defaultDiscountPct) || 0));
  };

  const newBill = () => {
    setDone(null);
    setTimeout(() => searchRef.current?.focus(), 50);
  };

  useHotkeys(
    {
      f2: () => searchRef.current?.focus(),
      f4: () => searchRef.current?.focus(),
      f3: () => patientRef.current?.focus(),
      f9: () => draft.lines.length && complete(),
      'mod+enter': () => draft.lines.length && complete(),
      'alt+1': () => update({ payment: { ...draft.payment, method: 'cash' } }),
      'alt+2': () => update({ payment: { ...draft.payment, method: 'upi' } }),
      'alt+3': () => update({ payment: { ...draft.payment, method: 'debit' } }),
      'alt+4': () => update({ payment: { ...draft.payment, method: 'credit' } }),
      'alt+5': () => update({ payment: { ...draft.payment, method: 'other' } }),
    },
    [draft, lineErrors, totals],
    { enabled: !done && !batchFor && !newPatient }
  );

  const payable = inrParts(totals.total);
  const change = draft.payment.method === 'cash' && Number(draft.payment.tendered) > totals.total ? Number(draft.payment.tendered) - totals.total : 0;
  const rxBlocked = rxNeeded && state.settings.requireRxVerification && (!draft.patient || !draft.rx.verified || !draft.rx.doctor.trim());
  const canPay = draft.lines.length > 0 && !Object.keys(lineErrors).length && !rxBlocked;

  return (
    <div className="pos">
      <div className="pos-main">
        <PatientPicker
          ref={patientRef}
          patient={draft.patient}
          onSelect={(p) => update({ patient: p })}
          onNew={(q) => setNewPatient(/^\d+$/.test(q.replace(/\s/g, '')) ? { mobile: q.replace(/\s/g, '') } : { name: q })}
          onRepeat={repeatBill}
          onViewBill={setViewBill}
        />

        <MedicineSearch ref={searchRef} lines={draft.lines} onAdd={(m) => addMedicine(m)} onPickBatch={setBatchFor} />

        <section className="panel pos-cart" aria-label="Bill items">
          <div className="pos-cart-head">
            <div className="row" style={{ gap: 10 }}>
              <h3>Bill items</h3>
              {draft.lines.length > 0 && <span className="badge num">{draft.lines.length} items · {num(totals.qty)} qty</span>}
            </div>
            {draft.lines.length > 0 && (
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>
                <Trash2 /> Clear bill
              </button>
            )}
          </div>
          {draft.lines.length === 0 ? (
            <EmptyState icon={ReceiptText} title="Start by adding medicines">
              Type a few letters of a medicine, brand or salt, then press Enter. The batch that expires first is picked for you.
              <span className="shortcut-grid">
                <span><Kbd>F4</Kbd> Search medicine</span>
                <span><Kbd>F3</Kbd> Find patient</span>
                <span><Kbd>→</Kbd> Choose batch</span>
                <span><Kbd>F9</Kbd> Complete payment</span>
              </span>
            </EmptyState>
          ) : (
            <div className="table-wrap pos-table-wrap">
              <table className="table pos-table">
                <thead>
                  <tr>
                    <th style={{ width: 28 }}>#</th>
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th>Expiry</th>
                    <th className="center">Qty</th>
                    <th className="num">Unit price</th>
                    <th className="num">Disc %</th>
                    <th className="num">Total</th>
                    <th style={{ width: 36 }} aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {draft.lines.map((l, i) => {
                    const med = medById.get(l.medicineId);
                    const a = lineAmounts(l);
                    const err = lineErrors[l.key];
                    const batchOpts = med ? fefoSort(med.batches.filter((b) => b.qty > 0 || b.id === l.batchId)) : [];
                    const d = med ? daysToExpiry({ expDate: l.expDate }) : 0;
                    const batchQty = med?.batches.find((b) => b.id === l.batchId)?.qty ?? 0;
                    return (
                      <tr key={l.key} className={cx(flash === l.key && 'flash', err && 'has-error')} onAnimationEnd={() => setFlash(null)}>
                        <td className="subtle num">{i + 1}</td>
                        <td>
                          <div className="row" style={{ gap: 6 }}>
                            <span className="cell-title truncate" style={{ maxWidth: 240 }}>{l.name}</span>
                            <RxBadge schedule={l.schedule} />
                          </div>
                          <div className="cell-sub truncate" style={{ maxWidth: 280 }}>
                            {l.brand} · GST {l.gstRate}%
                            {err && <span className="text-danger"> · {err}</span>}
                          </div>
                        </td>
                        <td>
                          <div className="batch-cell">
                            <select
                              className="select input-sm mono"
                              value={l.batchId}
                              onChange={(e) => changeBatch(l, e.target.value)}
                              disabled={!state.settings.allowManualBatch || batchOpts.length < 2}
                              aria-label={`Batch for ${l.name}`}
                            >
                              {batchOpts.map((b) => {
                                const exp = daysToExpiry(b) < 0;
                                return (
                                  <option key={b.id} value={b.id} disabled={exp}>
                                    {b.batchNo} · {b.qty} left{exp ? ' · expired' : ''}
                                  </option>
                                );
                              })}
                            </select>
                            {l.manual ? (
                              <span className="badge badge-warning tip" data-tip="Not the earliest-expiring batch">Manual</span>
                            ) : (
                              <span className="badge badge-brand tip" data-tip="First expiry, first out">FEFO</span>
                            )}
                          </div>
                        </td>
                        <td className={cx('num nowrap', d <= state.settings.expirySoonDays && 'text-warning')}>{fmtExpiry(l.expDate)}</td>
                        <td className="center">
                          <div className={cx('stepper', err && 'is-invalid')}>
                            <button type="button" onClick={() => (l.qty <= 1 ? removeLine(l.key) : updateLine(l.key, { qty: l.qty - 1 }))} aria-label={`Decrease ${l.name}`}>
                              <Minus size={12} />
                            </button>
                            <input
                              className="num"
                              value={l.qty}
                              inputMode="numeric"
                              aria-label={`Quantity of ${l.name}`}
                              onChange={(e) => updateLine(l.key, { qty: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })}
                              onFocus={(e) => e.target.select()}
                              onKeyDown={(e) => e.key === 'Enter' && searchRef.current?.focus()}
                            />
                            <button type="button" onClick={() => updateLine(l.key, { qty: l.qty + 1 })} disabled={l.qty >= batchQty} aria-label={`Increase ${l.name}`}>
                              <Plus size={12} />
                            </button>
                          </div>
                        </td>
                        <td className="num">
                          <div>{inr(l.unitPrice)}</div>
                          {l.unitPrice < l.mrp && <div className="cell-sub" style={{ textDecoration: 'line-through' }}>{inr(l.mrp)}</div>}
                        </td>
                        <td className="num">
                          <input
                            className="input input-sm num disc-input"
                            value={l.discountPct || ''}
                            placeholder="0"
                            inputMode="decimal"
                            aria-label={`Discount for ${l.name}`}
                            onChange={(e) => {
                              const v = Math.min(100, Math.max(0, Number(e.target.value.replace(/[^\d.]/g, '')) || 0));
                              updateLine(l.key, { discountPct: v });
                            }}
                          />
                        </td>
                        <td className="num strong">
                          {inr(a.net)}
                          {a.discount > 0 && <div className="cell-sub text-success">−{inr(a.discount)}</div>}
                        </td>
                        <td>
                          <button className="btn btn-danger-ghost btn-icon btn-sm" onClick={() => removeLine(l.key)} aria-label={`Remove ${l.name}`}>
                            <X />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <aside className="pos-side" aria-label="Payment">
        <div className="pos-side-scroll">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <div>
              <div className="caps">Next invoice</div>
              <div className="mono strong">{nextInvoice}</div>
            </div>
            <span className="badge">{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
          </div>

          {rxNeeded && (
            <div className={cx('rx-box', draft.rx.verified && draft.patient && draft.rx.doctor.trim() ? 'is-ok' : '')}>
              <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                {draft.rx.verified ? <ShieldCheck size={16} className="text-success" /> : <ShieldAlert size={16} className="text-rx" />}
                <div className="grow">
                  <div className="strong">Prescription check</div>
                  <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>
                    {draft.lines.filter((l) => requiresRx({ schedule: l.schedule })).length} item(s) need a valid prescription{h1 ? ' · H1 register entry' : ''}
                  </div>
                </div>
              </div>
              {!draft.patient && (
                <div className="callout callout-warning" style={{ marginBottom: 10 }}>
                  <AlertTriangle />
                  <span>Select or register the patient. Prescription medicines can't go on a walk-in bill.</span>
                </div>
              )}
              <div className="stack" style={{ gap: 10 }}>
                <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <Field label="Doctor" required className="grow">
                    <input className="input input-sm" value={draft.rx.doctor} onChange={(e) => update({ rx: { ...draft.rx, doctor: e.target.value } })} placeholder="Dr. name" />
                  </Field>
                  <Field label="Reg. no." className="grow">
                    <input className="input input-sm" value={draft.rx.regNo} onChange={(e) => update({ rx: { ...draft.rx, regNo: e.target.value } })} placeholder="Optional" />
                  </Field>
                </div>
                <Field label="Prescription date">
                  <input type="date" className="input input-sm" value={draft.rx.rxDate} max={isoDate(new Date())} onChange={(e) => update({ rx: { ...draft.rx, rxDate: e.target.value } })} />
                </Field>
                <label className="checkbox">
                  <input type="checkbox" checked={draft.rx.verified} onChange={(e) => update({ rx: { ...draft.rx, verified: e.target.checked } })} />
                  <span>I've seen the original prescription, it's valid and signed, and it covers these medicines and quantities.</span>
                </label>
              </div>
            </div>
          )}

          <dl className="summary">
            <div><dt>Items</dt><dd className="num">{totals.items} <span className="subtle">· {num(totals.qty)} qty</span></dd></div>
            <div><dt>Subtotal <span className="subtle">(MRP-based)</span></dt><dd className="num">{inr(totals.gross)}</dd></div>
            {totals.lineDiscount > 0 && <div><dt>Item discounts</dt><dd className="num text-success">−{inr(totals.lineDiscount)}</dd></div>}
            <div className="summary-discount">
              <dt>
                Bill discount
                <span className="disc-wrap">
                  <input
                    className="input input-sm num disc-input"
                    value={draft.extraDiscountPct || ''}
                    placeholder="0"
                    inputMode="decimal"
                    aria-label="Bill discount percent"
                    onChange={(e) => update({ extraDiscountPct: Math.min(100, Math.max(0, Number(e.target.value.replace(/[^\d.]/g, '')) || 0)) })}
                  />
                  %
                </span>
              </dt>
              <dd className={cx('num', totals.billDiscount > 0 && 'text-success')}>{totals.billDiscount > 0 ? `−${inr(totals.billDiscount)}` : inr(0)}</dd>
            </div>
            <div><dt>Taxable value</dt><dd className="num">{inr(totals.taxable)}</dd></div>
            <div>
              <dt className="row" style={{ gap: 4 }}>
                GST included
                <span className="tip" data-tip={totals.gstBreakup.map((g) => `${g.rate}%: ${inr(g.gst)}`).join('  ·  ') || 'No items'}><Info size={12} className="subtle" /></span>
              </dt>
              <dd className="num">{inr(totals.gst)}</dd>
            </div>
            <div className="subtle-row"><dt>CGST / SGST</dt><dd className="num">{inr(totals.cgst)} / {inr(totals.sgst)}</dd></div>
            {totals.roundOff !== 0 && <div className="subtle-row"><dt>Round off</dt><dd className="num">{totals.roundOff > 0 ? '+' : '−'}{inr(Math.abs(totals.roundOff))}</dd></div>}
          </dl>

          <div className="payable" aria-live="polite">
            <div className="caps">Payable</div>
            <div className="payable-amount num">
              <span className="sym">{payable.symbol}</span>
              {payable.whole}
              <span className="paise">.{payable.paise}</span>
            </div>
            {totals.discount > 0 && <div className="text-success" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Saving {inr(totals.discount)}</div>}
          </div>

          <div className="pay-methods" role="radiogroup" aria-label="Payment method">
            {PAYMENT_METHODS.map((m) => {
              const I = PAY_ICONS[m.id];
              return (
                <button
                  key={m.id}
                  role="radio"
                  aria-checked={draft.payment.method === m.id}
                  className={cx('pay-method', draft.payment.method === m.id && 'is-active')}
                  onClick={() => update({ payment: { ...draft.payment, method: m.id } })}
                  title={`Alt+${m.key}`}
                >
                  <I />
                  <span>{m.short}</span>
                </button>
              );
            })}
          </div>

          <div className="pay-detail">
            {draft.payment.method === 'cash' && (
              <>
                <Field label="Cash received">
                  <div className="input-wrap">
                    <span className="input-prefix-text">₹</span>
                    <input ref={tenderRef} className="input num" style={{ paddingLeft: 24 }} inputMode="decimal" placeholder={String(totals.total)} value={draft.payment.tendered} onChange={(e) => update({ payment: { ...draft.payment, tendered: e.target.value.replace(/[^\d.]/g, '') } })} />
                  </div>
                </Field>
                <div className="quick-cash">
                  {[...new Set([totals.total, Math.ceil(totals.total / 100) * 100, Math.ceil(totals.total / 500) * 500, 2000].filter((v) => v >= totals.total && v > 0))].slice(0, 4).map((v) => (
                    <button key={v} className="btn btn-sm" onClick={() => update({ payment: { ...draft.payment, tendered: String(v) } })}>
                      {v === totals.total ? 'Exact' : inr(v).replace('.00', '')}
                    </button>
                  ))}
                </div>
                {change > 0 && (
                  <div className="change-due">
                    <span>Return change</span>
                    <strong className="num">{inr(change)}</strong>
                  </div>
                )}
              </>
            )}
            {draft.payment.method === 'upi' && (
              <>
                <Field label="UPI reference / UTR" hint="Optional. Copy from the customer’s payment screen.">
                  <input className="input mono" value={draft.payment.reference} onChange={(e) => update({ payment: { ...draft.payment, reference: e.target.value } })} placeholder="e.g. 4321 0987 6543" />
                </Field>
                <div className="callout"><Info /><span>Confirm the amount has reached your UPI account before completing. This app records the payment; it doesn’t collect it.</span></div>
              </>
            )}
            {(draft.payment.method === 'debit' || draft.payment.method === 'credit') && (
              <>
                <Field label="Approval code or last 4 digits" hint="Optional, from the card machine slip.">
                  <input className="input mono" maxLength={12} value={draft.payment.reference} onChange={(e) => update({ payment: { ...draft.payment, reference: e.target.value } })} />
                </Field>
                <div className="callout"><Info /><span>Charge the card on your POS machine first. No card terminal is connected to this app.</span></div>
              </>
            )}
            {draft.payment.method === 'other' && (
              <Field label="Payment details" required hint="e.g. Store credit, cheque no., insurance">
                <input className="input" value={draft.payment.note} onChange={(e) => update({ payment: { ...draft.payment, note: e.target.value } })} />
              </Field>
            )}
          </div>
        </div>

        <div className="pos-side-foot">
          {submitError && <div className="callout callout-danger" style={{ marginBottom: 10 }}><AlertTriangle /><span>{submitError}</span></div>}
          {!submitError && rxBlocked && draft.lines.length > 0 && (
            <div className="callout callout-warning" style={{ marginBottom: 10 }}><FileCheck2 /><span>Complete the prescription check to enable payment.</span></div>
          )}
          <button className="btn btn-primary btn-lg btn-block pay-btn" disabled={!canPay} onClick={complete}>
            <CircleDollarSign />
            {draft.lines.length ? `Complete · ${inr(totals.total)}` : 'Complete payment'}
            <Kbd>F9</Kbd>
          </button>
          <div className="pos-hint">
            <Sparkles size={12} /> Stock updates the moment you complete · <Kbd>{modKey}</Kbd>+<Kbd>Enter</Kbd> also works
          </div>
        </div>
      </aside>

      {batchFor && (
        <BatchPicker medicine={batchFor} lines={draft.lines} allowManual={state.settings.allowManualBatch} onClose={() => { setBatchFor(null); searchRef.current?.focus(); }} onConfirm={(b, q) => addFromBatch(batchFor, b, q)} />
      )}
      {newPatient && (
        <PatientFormModal prefill={newPatient} onClose={() => setNewPatient(null)} onSaved={(p) => { update({ patient: p }); setTimeout(() => searchRef.current?.focus(), 50); }} />
      )}
      {confirmClear && (
        <ConfirmDialog
          title="Clear this bill?"
          description={`${draft.lines.length} items and the selected patient will be removed. Nothing has been charged.`}
          confirmLabel="Clear bill"
          danger
          onClose={() => setConfirmClear(false)}
          onConfirm={() => { setDraft(emptyDraft(Number(state.settings.defaultDiscountPct) || 0)); setConfirmClear(false); searchRef.current?.focus(); }}
        />
      )}
      {done && <BillDetails bill={done} success go={go} onClose={newBill} />}
      {viewBill && <BillDetails bill={viewBill} onClose={() => setViewBill(null)} />}
    </div>
  );
}
