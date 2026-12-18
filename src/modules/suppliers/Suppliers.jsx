import { useMemo, useState } from 'react';
import { Building2, Edit3, Mail, MapPin, Phone, Plus, Search, Trash2, Truck, X } from 'lucide-react';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';
import { ConfirmDialog, Drawer, Modal } from '../../components/ui/Modal';
import { EmptyState, Field } from '../../components/ui/Field';
import { fmtDate, fmtMobile, initials, inr, num, pluralize } from '../../utils/format';

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export default function Suppliers({ route, go }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);

  const stats = useMemo(() => {
    const map = new Map();
    for (const p of state.purchases) {
      const x = map.get(p.supplierId) || { n: 0, total: 0, last: null };
      x.n += 1;
      x.total += p.total;
      if (!x.last || p.date > x.last) x.last = p.date;
      map.set(p.supplierId, x);
    }
    return map;
  }, [state.purchases]);

  const medCount = (id) => state.medicines.filter((m) => m.supplierId === id).length;
  const list = state.suppliers.filter((s) => `${s.name} ${s.contact} ${s.phone} ${s.gstin}`.toLowerCase().includes(q.trim().toLowerCase()));
  const open = route.id ? state.suppliers.find((s) => s.id === route.id) : null;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Suppliers</h1>
          <p>{pluralize(state.suppliers.length, 'distributor')} · {inr(state.purchases.reduce((a, p) => a + p.total, 0))} purchased in total</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => go('inventory?receive=1')}><Truck /> Receive stock</button>
          <button className="btn btn-primary" onClick={() => setEditing({})}><Plus /> Add supplier</button>
        </div>
      </div>

      <div className="toolbar toolbar-bare">
        <div className="input-wrap" style={{ maxWidth: 360 }}>
          <Search />
          <input className="input" placeholder="Search supplier, contact or GSTIN" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search suppliers" />
          {q && <span className="input-suffix"><button className="btn btn-ghost btn-icon btn-sm" onClick={() => setQ('')} aria-label="Clear search"><X /></button></span>}
        </div>
      </div>

      {list.length === 0 ? (
        <section className="panel">
          <EmptyState icon={Building2} title={q ? 'No supplier matches that search' : 'No suppliers yet'} action={<button className="btn btn-primary" onClick={() => setEditing({})}><Plus /> Add supplier</button>}>
            Suppliers are linked to the stock you receive, so you can see who supplied each batch.
          </EmptyState>
        </section>
      ) : (
        <div className="supplier-grid">
          {list.map((s) => {
            const st = stats.get(s.id) || { n: 0, total: 0, last: null };
            return (
              <button key={s.id} className="supplier-card" onClick={() => go(`suppliers/${s.id}`)}>
                <div className="row" style={{ gap: 12 }}>
                  <span className="avatar avatar-square">{initials(s.name)}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="cell-title truncate">{s.name}</div>
                    <div className="cell-sub truncate">{s.contact} · {fmtMobile(s.phone)}</div>
                  </div>
                </div>
                <div className="supplier-stats">
                  <div><span className="stat-label">Purchased</span><strong className="num">{inr(st.total)}</strong></div>
                  <div><span className="stat-label">Deliveries</span><strong className="num">{st.n}</strong></div>
                  <div><span className="stat-label">Medicines</span><strong className="num">{medCount(s.id)}</strong></div>
                </div>
                <div className="subtle mono" style={{ fontSize: 'var(--text-xs)' }}>GSTIN {s.gstin || '—'}{st.last ? ` · last ${fmtDate(st.last)}` : ''}</div>
              </button>
            );
          })}
        </div>
      )}

      {open && <SupplierDrawer supplier={open} onClose={() => go('suppliers')} onEdit={() => setEditing(open)} />}
      {editing && <SupplierForm initial={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SupplierDrawer({ supplier, onClose, onEdit }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const [del, setDel] = useState(false);
  const purchases = state.purchases.filter((p) => p.supplierId === supplier.id);
  const medName = (id) => state.medicines.find((m) => m.id === id)?.name || 'Removed medicine';
  const linked = state.medicines.filter((m) => m.supplierId === supplier.id || m.batches.some((b) => b.supplierId === supplier.id));

  return (
    <Drawer
      width={600}
      onClose={onClose}
      header={<div><h2>{supplier.name}</h2><div className="subtle" style={{ marginTop: 4 }}>{supplier.contact}</div></div>}
      footer={
        <>
          <button className="btn btn-danger-ghost" style={{ marginRight: 'auto' }} onClick={() => setDel(true)}><Trash2 /> Delete</button>
          <button className="btn" onClick={onEdit}><Edit3 /> Edit</button>
        </>
      }
    >
      <dl className="dl">
        <div><dt><Phone size={11} /> Phone</dt><dd className="num"><a href={`tel:${supplier.phone}`}>{fmtMobile(supplier.phone)}</a></dd></div>
        <div><dt><Mail size={11} /> Email</dt><dd>{supplier.email ? <a href={`mailto:${supplier.email}`}>{supplier.email}</a> : '—'}</dd></div>
        <div><dt><MapPin size={11} /> Address</dt><dd>{supplier.address || '—'}</dd></div>
        <div><dt>GSTIN</dt><dd className="mono">{supplier.gstin || '—'}</dd></div>
      </dl>

      <h3 className="form-section-title" style={{ marginTop: 22 }}>Purchase records ({purchases.length})</h3>
      {purchases.length === 0 ? (
        <EmptyState small icon={Truck} title="No deliveries recorded yet" />
      ) : (
        <table className="table table-compact">
          <thead><tr><th>Date</th><th>Invoice</th><th>Items</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {purchases.slice(0, 40).map((p) => (
              <tr key={p.id}>
                <td className="nowrap">{fmtDate(p.date)}</td>
                <td className="mono">{p.supplierInvoice || '—'}</td>
                <td>{p.items.map((it) => <div key={it.batchId} className="truncate" style={{ maxWidth: 220 }}>{medName(it.medicineId)} <span className="subtle">· {it.batchNo} × {num(it.qty)}</span></div>)}</td>
                <td className="num strong">{inr(p.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {del && (
        <ConfirmDialog
          title={`Delete ${supplier.name}?`}
          description={linked.length ? `${pluralize(linked.length, 'medicine')} reference this supplier. Their batches and purchase records stay, but will show no supplier name.` : 'This supplier has no linked medicines.'}
          confirmLabel="Delete supplier"
          danger
          onClose={() => setDel(false)}
          onConfirm={() => { actions.deleteSupplier(supplier.id); toast.success('Supplier deleted', supplier.name); setDel(false); onClose(); }}
        />
      )}
    </Drawer>
  );
}

function SupplierForm({ initial, onClose }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const [f, setF] = useState(() => ({ name: '', contact: '', phone: '', email: '', address: '', gstin: '', ...initial }));
  const [touched, setTouched] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const errors = {};
  if (!f.name.trim()) errors.name = 'Enter the supplier name.';
  else if (state.suppliers.some((s) => s.id !== initial?.id && s.name.trim().toLowerCase() === f.name.trim().toLowerCase())) errors.name = 'A supplier with this name already exists.';
  if (!/^[6-9]\d{9}$|^0\d{9,11}$/.test(f.phone.replace(/[\s-]/g, ''))) errors.phone = 'Enter a 10-digit mobile or a landline with STD code.';
  if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) errors.email = 'Enter a valid email address.';
  if (f.gstin && !GSTIN_RE.test(f.gstin.toUpperCase())) errors.gstin = 'GSTIN should be 15 characters, like 27ABCDE1234F1Z5.';
  const ok = Object.keys(errors).length === 0;

  const save = () => {
    setTouched(true);
    if (!ok) return;
    const data = { ...f, name: f.name.trim(), phone: f.phone.replace(/[\s-]/g, ''), gstin: f.gstin.toUpperCase() };
    if (initial) { actions.updateSupplier(initial.id, data); toast.success('Supplier updated', data.name); }
    else { actions.addSupplier(data); toast.success('Supplier added', data.name); }
    onClose();
  };

  const err = (k) => (touched ? errors[k] : undefined);
  return (
    <Modal
      title={initial ? 'Edit supplier' : 'Add supplier'}
      icon={<span className="modal-icon"><Building2 /></span>}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>{initial ? 'Save changes' : 'Add supplier'}</button></>}
    >
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Supplier name" required error={err('name')} className="span-2"><input className="input" value={f.name} onChange={set('name')} data-autofocus /></Field>
        <Field label="Contact person"><input className="input" value={f.contact} onChange={set('contact')} /></Field>
        <Field label="Phone" required error={err('phone')}><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email" error={err('email')}><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="GSTIN" error={err('gstin')}><input className="input mono" value={f.gstin} onChange={set('gstin')} maxLength={15} style={{ textTransform: 'uppercase' }} /></Field>
        <Field label="Address" className="span-2"><textarea className="textarea" rows={2} value={f.address} onChange={set('address')} /></Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
