import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Ban, Barcode, CornerDownLeft, Layers, Pill, Search, Sparkles } from 'lucide-react';
import { useStore } from '../../services/store';
import { Kbd } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { ColdBadge, RxBadge } from '../../components/ui/Badges';
import { cx, fmtExpiry, inr } from '../../utils/format';
import { daysToExpiry, fefoSort, searchMedicines, sellableBatches, sellableQty } from '../../utils/inventory';

/** Quantity of each batch already in the cart, so search shows what's really left. */
export function cartUsage(lines) {
  const m = new Map();
  for (const l of lines) m.set(l.batchId, (m.get(l.batchId) || 0) + l.qty);
  return m;
}

export const MedicineSearch = forwardRef(function MedicineSearch({ lines, onAdd, onPickBatch }, ref) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }));

  const results = useMemo(() => searchMedicines(state.medicines, q).slice(0, 8), [q, state.medicines]);
  const used = useMemo(() => cartUsage(lines), [lines]);
  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const avail = (m) => sellableBatches(m).reduce((s, b) => s + Math.max(0, b.qty - (used.get(b.id) || 0)), 0);

  const add = (m) => {
    const ok = onAdd(m);
    if (ok !== false) {
      setQ('');
      setOpen(false);
    }
  };

  const onKey = (e) => {
    if (!results.length) {
      if (e.key === 'Escape') setQ('');
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); setOpen(true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); onPickBatch(results[idx]); }
    else if (e.key === 'ArrowRight' && e.target.selectionStart === q.length) { e.preventDefault(); onPickBatch(results[idx]); }
    else if (e.key === 'Enter') { e.preventDefault(); add(results[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); setQ(''); setOpen(false); }
  };

  const isBarcode = /^\d{8,}$/.test(q.trim());

  return (
    <div className="pos-search">
      <div className="input-wrap">
        <Search className="lg" />
        <input
          ref={inputRef}
          className="input input-lg"
          placeholder="Search medicine by name, brand, composition, or scan a barcode"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKey}
          aria-label="Search medicines"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="med-results"
          autoComplete="off"
          spellCheck={false}
        />
        <span className="input-suffix">
          {isBarcode ? <span className="badge badge-info"><Barcode /> Barcode</span> : <Kbd>F4</Kbd>}
        </span>
      </div>

      {open && q.trim() && (
        <div className="popover pos-results" id="med-results" role="listbox" ref={listRef}>
          {results.length === 0 ? (
            <div className="empty empty-sm">
              <div className="empty-art"><Pill /></div>
              <h3>No medicine matches “{q}”</h3>
              <p>Try the generic name (e.g. “paracetamol”) or check the spelling.</p>
            </div>
          ) : (
            <>
              <div className="pos-results-head caps">
                <span>Medicine</span>
                <span className="desktop-only">Nearest batch</span>
                <span className="right">Stock</span>
                <span className="right">Price</span>
              </div>
              {results.map((m, i) => {
                const a = avail(m);
                const fefo = fefoSort(sellableBatches(m))[0];
                const onlyExpired = sellableQty(m) === 0 && m.batches.some((b) => b.qty > 0 && daysToExpiry(b) < 0);
                const disabled = a <= 0;
                return (
                  <div
                    key={m.id}
                    role="option"
                    aria-selected={i === idx}
                    aria-disabled={disabled}
                    className={cx('pos-result', i === idx && 'is-active', disabled && 'is-disabled')}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => setIdx(i)}
                    onClick={() => !disabled && add(m)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 6 }}>
                        <span className="strong truncate">{m.name}</span>
                        <RxBadge schedule={m.schedule} />
                        {m.coldChain && <ColdBadge />}
                      </div>
                      <div className="subtle truncate" style={{ fontSize: 'var(--text-xs)' }}>
                        {m.brand} · {m.generic} · {m.form} · {m.pack}
                      </div>
                    </div>
                    <div className="desktop-only" style={{ fontSize: 'var(--text-xs)' }}>
                      {fefo ? (
                        <>
                          <span className="mono">{fefo.batchNo}</span>
                          <div className={cx('subtle', daysToExpiry(fefo) <= state.settings.expirySoonDays && 'text-warning')}>exp {fmtExpiry(fefo.expDate)}</div>
                        </>
                      ) : (
                        <span className="subtle">—</span>
                      )}
                    </div>
                    <div className="right">
                      {disabled ? (
                        <span className="badge badge-danger">
                          <Ban /> {onlyExpired ? 'Only expired' : sellableQty(m) > 0 ? 'All in bill' : 'Out of stock'}
                        </span>
                      ) : (
                        <span className={cx('num strong', a <= m.minStock && 'text-warning')}>{a}<span className="subtle" style={{ fontWeight: 400 }}> {m.unit}s</span></span>
                      )}
                    </div>
                    <div className="right">
                      <div className="num strong">{fefo ? inr(fefo.sellingPrice) : '—'}</div>
                      {fefo && fefo.sellingPrice < fefo.mrp && <div className="subtle num" style={{ fontSize: 'var(--text-2xs)', textDecoration: 'line-through' }}>MRP {inr(fefo.mrp)}</div>}
                    </div>
                    {i === idx && !disabled && (
                      <div className="pos-result-actions">
                        <button className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onPickBatch(m); }}>
                          <Layers /> Batches <Kbd>→</Kbd>
                        </button>
                        <span className="kbd-hint"><Kbd><CornerDownLeft size={10} /></Kbd> add</span>
                      </div>
                    )}
                  </div>
                );
              })}
              <div className="pos-results-foot">
                <span><Sparkles size={12} /> Enter adds the earliest-expiring batch (FEFO)</span>
                <span><Kbd>↑</Kbd><Kbd>↓</Kbd> move · <Kbd>→</Kbd> choose batch · <Kbd>Esc</Kbd> clear</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
});

/** Pick a specific batch and quantity. FEFO batch is recommended and preselected. */
export function BatchPicker({ medicine, lines, onClose, onConfirm, allowManual }) {
  const { state } = useStore();
  const used = cartUsage(lines);
  const sorted = fefoSort(medicine.batches.filter((b) => b.qty > 0));
  const fefoId = fefoSort(sellableBatches(medicine)).find((b) => b.qty - (used.get(b.id) || 0) > 0)?.id;
  const [sel, setSel] = useState(fefoId);
  const [qty, setQty] = useState(1);
  const b = sorted.find((x) => x.id === sel);
  const left = b ? b.qty - (used.get(b.id) || 0) : 0;
  const err = !b ? 'Choose a batch.' : qty < 1 ? 'Quantity must be at least 1.' : qty > left ? `Only ${left} left in this batch.` : null;

  return (
    <Modal
      size="lg"
      title={<span className="row" style={{ gap: 8 }}>{medicine.name} <RxBadge schedule={medicine.schedule} /></span>}
      description={`${medicine.brand} · ${medicine.generic} · ${medicine.pack}`}
      onClose={onClose}
      footer={
        <>
          <div className="left row" style={{ gap: 8 }}>
            <label className="field-label" htmlFor="bp-qty">Quantity</label>
            <div className="stepper">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease">−</button>
              <input id="bp-qty" className="num" value={qty} inputMode="numeric" onChange={(e) => setQty(Math.max(0, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))} onKeyDown={(e) => e.key === 'Enter' && !err && onConfirm(b, qty)} />
              <button type="button" onClick={() => setQty((q) => q + 1)} aria-label="Increase">+</button>
            </div>
            <span className="subtle">{medicine.unit}s</span>
            {err && qty > 0 && b && <span className="field-error">{err}</span>}
          </div>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!!err} onClick={() => onConfirm(b, qty)}>Add to bill</button>
        </>
      }
    >
      {!allowManual && <div className="callout callout-info" style={{ marginBottom: 12 }}><Sparkles /> Manual batch selection is turned off in Settings, so the FEFO batch is used.</div>}
      <div className="batch-options" role="radiogroup" aria-label="Batches">
        {sorted.map((x) => {
          const d = daysToExpiry(x);
          const expired = d < 0;
          const remaining = x.qty - (used.get(x.id) || 0);
          const disabled = expired || remaining <= 0 || (!allowManual && x.id !== fefoId);
          const soon = !expired && d <= state.settings.expirySoonDays;
          return (
            <label key={x.id} className={cx('batch-option', sel === x.id && 'is-selected', disabled && 'is-disabled')}>
              <input type="radio" name="batch" checked={sel === x.id} disabled={disabled} onChange={() => setSel(x.id)} />
              <div className="grow">
                <div className="row" style={{ gap: 8 }}>
                  <span className="mono strong">{x.batchNo}</span>
                  {x.id === fefoId && <span className="badge badge-brand"><Sparkles /> FEFO · recommended</span>}
                  {expired && <span className="badge badge-danger">Expired · can't be sold</span>}
                  {soon && <span className="badge badge-warning">Expires in {d} days</span>}
                </div>
                <div className="subtle" style={{ fontSize: 'var(--text-xs)', marginTop: 2 }}>
                  Mfg {fmtExpiry(x.mfgDate)} · Exp {fmtExpiry(x.expDate)}
                </div>
              </div>
              <div className="right">
                <div className="num strong">{remaining} <span className="subtle" style={{ fontWeight: 400 }}>left</span></div>
                {used.get(x.id) ? <div className="subtle num" style={{ fontSize: 'var(--text-2xs)' }}>{used.get(x.id)} already in bill</div> : null}
              </div>
              <div className="right" style={{ minWidth: 92 }}>
                <div className="num strong">{inr(x.sellingPrice)}</div>
                <div className="subtle num" style={{ fontSize: 'var(--text-2xs)' }}>MRP {inr(x.mrp)}</div>
              </div>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
