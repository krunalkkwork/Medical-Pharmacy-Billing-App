import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { AlertOctagon, History, Plus, RotateCcw, Search, UserPlus, UserRound, X } from 'lucide-react';
import { useStore } from '../../services/store';
import { Kbd } from '../../components/ui/Field';
import { Drawer } from '../../components/ui/Modal';
import { cx, fmtDate, fmtMobile, initials, inr, relTime } from '../../utils/format';
import { paymentLabel } from '../../utils/billing';

export function patientStats(bills, patientId) {
  const mine = bills.filter((b) => b.patientId === patientId);
  return { bills: mine, count: mine.length, total: mine.reduce((s, b) => s + b.totals.total, 0), last: mine[0]?.createdAt || null };
}

export const PatientPicker = forwardRef(function PatientPicker({ patient, onSelect, onNew, onRepeat, onViewBill }, ref) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [history, setHistory] = useState(false);
  const inputRef = useRef(null);
  useImperativeHandle(ref, () => ({ focus: () => (patient ? setHistory(false) : inputRef.current?.focus()), clear: () => onSelect(null) }));

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const digits = s.replace(/\D/g, '');
    return state.patients
      .filter((p) => (digits.length >= 3 && p.mobile.includes(digits)) || p.name.toLowerCase().includes(s))
      .slice(0, 6);
  }, [q, state.patients]);

  const stats = useMemo(() => (patient ? patientStats(state.bills, patient.id) : null), [patient, state.bills]);
  const choose = (p) => {
    onSelect(p);
    setQ('');
    setOpen(false);
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(results.length, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (idx < results.length && results[idx]) choose(results[idx]);
      else onNew(q);
    } else if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
  };

  if (patient) {
    return (
      <div className="pos-patient is-selected">
        <span className="avatar">{initials(patient.name)}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="strong truncate" style={{ fontSize: 'var(--text-md)' }}>{patient.name}</span>
            {patient.age ? <span className="subtle">{patient.age}{patient.gender ? ` · ${patient.gender[0]}` : ''}</span> : null}
            {patient.allergies && (
              <span className="badge badge-danger tip" data-tip="Check every medicine against this allergy">
                <AlertOctagon /> Allergy: {patient.allergies}
              </span>
            )}
          </div>
          <div className="pos-patient-meta">
            <span className="num">{fmtMobile(patient.mobile)}</span>
            {patient.address && <span className="truncate">{patient.address}</span>}
            <span>{stats.count ? `${stats.count} bills · last ${relTime(stats.last)}` : 'First visit'}</span>
          </div>
        </div>
        {stats.count > 0 && (
          <button className="btn btn-sm" onClick={() => setHistory(true)}>
            <History /> History
          </button>
        )}
        <button className="btn btn-ghost btn-icon btn-sm tip" data-tip="Change patient" onClick={() => { onSelect(null); setTimeout(() => inputRef.current?.focus(), 0); }} aria-label="Change patient">
          <X />
        </button>
        {history && (
          <Drawer
            onClose={() => setHistory(false)}
            width={560}
            header={
              <div>
                <div className="row" style={{ gap: 10 }}>
                  <span className="avatar">{initials(patient.name)}</span>
                  <div>
                    <h2>{patient.name}</h2>
                    <div className="subtle num">{fmtMobile(patient.mobile)} · {stats.count} bills · {inr(stats.total)} total</div>
                  </div>
                </div>
              </div>
            }
          >
            <div className="stack" style={{ gap: 10 }}>
              {stats.bills.slice(0, 20).map((b) => (
                <div key={b.id} className="history-card">
                  <div className="row-between">
                    <div>
                      <div className="strong mono">{b.invoiceNo}</div>
                      <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>{fmtDate(b.createdAt)} · {paymentLabel(b.payment.method)}{b.rx ? ` · ${b.rx.doctor}` : ''}</div>
                    </div>
                    <div className="num strong">{inr(b.totals.total)}</div>
                  </div>
                  <ul className="history-items">
                    {b.items.map((it, i) => (
                      <li key={i}>
                        <span className="truncate">{it.name}</span>
                        <span className="subtle num">× {it.qty}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button className="btn btn-sm btn-ghost" onClick={() => onViewBill(b)}>View invoice</button>
                    <button className="btn btn-sm btn-soft" onClick={() => { onRepeat(b); setHistory(false); }}>
                      <RotateCcw /> Repeat these medicines
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Drawer>
        )}
      </div>
    );
  }

  return (
    <div className="pos-patient">
      <div className="input-wrap grow" style={{ position: 'relative' }}>
        <Search />
        <input
          ref={inputRef}
          className="input"
          placeholder="Find patient by mobile or name"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setIdx(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKey}
          aria-label="Find patient"
          aria-expanded={open && !!q}
          role="combobox"
        />
        <span className="input-suffix"><Kbd>F3</Kbd></span>
        {open && q.trim() && (
          <div className="popover pos-dropdown" role="listbox">
            {results.map((p, i) => {
              const st = patientStats(state.bills, p.id);
              return (
                <button key={p.id} className={cx('menu-item', i === idx && 'is-active')} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(p)} onMouseMove={() => setIdx(i)} role="option" aria-selected={i === idx}>
                  <span className="avatar avatar-sm">{initials(p.name)}</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="strong" style={{ fontWeight: 'var(--weight-medium)', display: 'block' }}>{p.name}</span>
                    <span className="subtle num" style={{ fontSize: 'var(--text-xs)' }}>{fmtMobile(p.mobile)} · {st.count ? `${st.count} bills` : 'No bills yet'}</span>
                  </span>
                  {p.allergies && <span className="badge badge-danger">Allergy</span>}
                </button>
              );
            })}
            {results.length > 0 && <div className="menu-sep" />}
            <button className={cx('menu-item', idx === results.length && 'is-active')} onMouseDown={(e) => e.preventDefault()} onClick={() => onNew(q)} onMouseMove={() => setIdx(results.length)}>
              <Plus /> Register “{q.trim()}” as a new patient
            </button>
          </div>
        )}
      </div>
      <button className="btn" onClick={() => onNew('')}>
        <UserPlus /> New patient
      </button>
      <span className="pos-walkin tip" data-tip="OTC medicines can be billed without a patient">
        <UserRound size={14} /> Walk-in
      </span>
    </div>
  );
});
