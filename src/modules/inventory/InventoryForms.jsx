import { useMemo, useState } from 'react';
import { PackagePlus, Truck } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Field } from '../../components/ui/Field';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';
import { CATEGORIES, FORMS, GST_SLABS, SCHEDULES, UNITS } from '../../constants/medicine';
import { isoDate, round2 } from '../../utils/format';
import { searchMedicines } from '../../utils/inventory';

const EMPTY_MED = { name: '', brand: '', generic: '', category: 'Analgesic', form: 'Tablet', strength: '', manufacturer: '', schedule: 'OTC', gstRate: 5, unit: 'strip', pack: '', minStock: 10, hsn: '3004', barcode: '', supplierId: '', coldChain: false };

function batchErrors(b, { requireQty = true } = {}) {
  const e = {};
  if (!b.batchNo.trim()) e.batchNo = 'Enter the batch number from the pack.';
  if (!b.expDate) e.expDate = 'Enter the expiry date.';
  if (b.mfgDate && b.expDate && new Date(b.mfgDate) >= new Date(b.expDate)) e.expDate = 'Expiry must be after manufacturing date.';
  if (b.expDate && new Date(b.expDate) < new Date()) e.expDate = 'This batch has already expired.';
  if (requireQty && !(Number(b.qty) > 0)) e.qty = 'Quantity must be more than 0.';
  if (!(Number(b.mrp) > 0)) e.mrp = 'Enter the MRP.';
  if (!(Number(b.purchasePrice) > 0)) e.purchasePrice = 'Enter the purchase rate.';
  if (Number(b.sellingPrice) > Number(b.mrp)) e.sellingPrice = 'Selling price can’t be above MRP.';
  if (!(Number(b.sellingPrice) > 0)) e.sellingPrice = 'Enter the selling price.';
  if (Number(b.purchasePrice) > Number(b.sellingPrice) && !e.sellingPrice) e.purchasePrice = 'Purchase rate is above the selling price.';
  return e;
}

function BatchFields({ b, set, errors, suppliers }) {
  const margin = Number(b.sellingPrice) && Number(b.purchasePrice) ? ((Number(b.sellingPrice) - Number(b.purchasePrice)) / Number(b.sellingPrice)) * 100 : null;
  return (
    <>
      <Field label="Batch number" required error={errors.batchNo}>
        <input className="input mono" value={b.batchNo} onChange={set('batchNo')} aria-invalid={!!errors.batchNo} />
      </Field>
      <Field label="Supplier" required>
        <select className="select" value={b.supplierId} onChange={set('supplierId')}>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>
      <Field label="Manufacturing date">
        <input type="month" className="input" value={b.mfgDate?.slice(0, 7) || ''} onChange={(e) => set('mfgDate')({ target: { value: e.target.value ? `${e.target.value}-01` : '' } })} />
      </Field>
      <Field label="Expiry date" required error={errors.expDate}>
        <input type="month" className="input" value={b.expDate?.slice(0, 7) || ''} onChange={(e) => set('expDate')({ target: { value: e.target.value ? `${e.target.value}-28` : '' } })} aria-invalid={!!errors.expDate} />
      </Field>
      <Field label="Quantity received" required error={errors.qty}>
        <input className="input num" inputMode="numeric" value={b.qty} onChange={set('qty')} aria-invalid={!!errors.qty} />
      </Field>
      <Field label="Supplier invoice no.">
        <input className="input" value={b.supplierInvoice} onChange={set('supplierInvoice')} />
      </Field>
      <Field label="Purchase rate (per unit)" required error={errors.purchasePrice}>
        <div className="input-wrap"><span className="input-prefix-text">₹</span><input className="input num" inputMode="decimal" value={b.purchasePrice} onChange={set('purchasePrice')} aria-invalid={!!errors.purchasePrice} /></div>
      </Field>
      <Field label="MRP (incl. GST)" required error={errors.mrp}>
        <div className="input-wrap"><span className="input-prefix-text">₹</span><input className="input num" inputMode="decimal" value={b.mrp} onChange={set('mrp')} aria-invalid={!!errors.mrp} /></div>
      </Field>
      <Field label="Selling price" required error={errors.sellingPrice} hint={margin != null && !errors.sellingPrice ? `Margin ${margin.toFixed(1)}%` : 'Usually equal to MRP'}>
        <div className="input-wrap"><span className="input-prefix-text">₹</span><input className="input num" inputMode="decimal" value={b.sellingPrice} onChange={set('sellingPrice')} aria-invalid={!!errors.sellingPrice} /></div>
      </Field>
    </>
  );
}

const emptyBatch = (supplierId) => ({ batchNo: '', mfgDate: '', expDate: '', qty: '', purchasePrice: '', mrp: '', sellingPrice: '', supplierId, supplierInvoice: '' });
const toBatch = (b) => ({ ...b, qty: parseInt(b.qty, 10) || 0, purchasePrice: round2(b.purchasePrice), mrp: round2(b.mrp), sellingPrice: round2(b.sellingPrice), mfgDate: b.mfgDate ? new Date(b.mfgDate).toISOString() : null, expDate: new Date(b.expDate).toISOString(), batchNo: b.batchNo.trim().toUpperCase() });

export function MedicineFormModal({ initial, onClose, onSaved }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const editing = !!initial;
  const [m, setM] = useState(() => ({ ...EMPTY_MED, supplierId: state.suppliers[0]?.id || '', ...initial }));
  const [withBatch, setWithBatch] = useState(!editing);
  const [b, setB] = useState(() => emptyBatch(initial?.supplierId || state.suppliers[0]?.id || ''));
  const [errors, setErrors] = useState({});
  const setF = (k) => (e) => setM((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setBF = (k) => (e) => setB((x) => ({ ...x, [k]: e.target.value, ...(k === 'mrp' && (!x.sellingPrice || x.sellingPrice === x.mrp) ? { sellingPrice: e.target.value } : {}) }));

  const submit = (e) => {
    e.preventDefault();
    const er = {};
    if (!m.name.trim()) er.name = 'Enter the medicine name.';
    if (!m.brand.trim()) er.brand = 'Enter the brand name.';
    if (!m.generic.trim()) er.generic = 'Enter the composition.';
    if (!(Number(m.minStock) >= 0)) er.minStock = 'Enter a reorder level.';
    const dup = state.medicines.find((x) => x.id !== initial?.id && x.brand.toLowerCase() === m.brand.trim().toLowerCase() && x.strength.toLowerCase() === m.strength.trim().toLowerCase());
    if (dup) er.brand = `${dup.brand} ${dup.strength} already exists in inventory.`;
    const be = withBatch ? batchErrors(b) : {};
    setErrors({ ...er, batch: be });
    if (Object.keys(er).length || Object.keys(be).length) return;
    const data = { ...m, name: m.name.trim(), brand: m.brand.trim(), generic: m.generic.trim(), strength: m.strength.trim(), gstRate: Number(m.gstRate), minStock: parseInt(m.minStock, 10) || 0 };
    if (editing) {
      actions.updateMedicine(initial.id, data);
      toast.success('Medicine updated', data.name);
      onSaved?.(initial.id);
    } else {
      const med = actions.addMedicine(data, withBatch ? toBatch(b) : null);
      toast.success('Medicine added', withBatch ? `${data.name} with batch ${toBatch(b).batchNo}` : `${data.name}. Receive stock to make it sellable.`);
      onSaved?.(med.id);
    }
    onClose();
  };

  return (
    <Modal
      size="lg"
      title={editing ? `Edit ${initial.name}` : 'Add medicine'}
      description={editing ? 'Product details apply to every batch. Edit batch prices and quantities from the batch list.' : 'Product details first, then the batch you have on hand.'}
      icon={!editing ? <span className="modal-icon"><PackagePlus /></span> : null}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="med-form">{editing ? 'Save changes' : 'Add medicine'}</button>
        </>
      }
    >
      <form id="med-form" className="form-grid" onSubmit={submit} noValidate>
        <h4 className="form-section-title caps">Product</h4>
        <Field label="Medicine name" required error={errors.name} className="span-2">
          <input className="input" value={m.name} onChange={setF('name')} placeholder="e.g. Paracetamol 650mg" aria-invalid={!!errors.name} data-autofocus />
        </Field>
        <Field label="Brand name" required error={errors.brand}>
          <input className="input" value={m.brand} onChange={setF('brand')} placeholder="e.g. Dolo 650" aria-invalid={!!errors.brand} />
        </Field>
        <Field label="Manufacturer">
          <input className="input" value={m.manufacturer} onChange={setF('manufacturer')} />
        </Field>
        <Field label="Generic name / composition" required error={errors.generic} className="span-2">
          <input className="input" value={m.generic} onChange={setF('generic')} placeholder="e.g. Paracetamol 650mg" aria-invalid={!!errors.generic} />
        </Field>
        <Field label="Category">
          <select className="select" value={m.category} onChange={setF('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Dosage form">
          <select className="select" value={m.form} onChange={setF('form')}>{FORMS.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Strength">
          <input className="input" value={m.strength} onChange={setF('strength')} placeholder="e.g. 650 mg" />
        </Field>
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <Field label="Sold per" className="grow">
            <select className="select" value={m.unit} onChange={setF('unit')}>{UNITS.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="Pack size" className="grow">
            <input className="input" value={m.pack} onChange={setF('pack')} placeholder="15 tablets" />
          </Field>
        </div>
        <Field label="Drug schedule" hint="Controls the prescription check at billing.">
          <select className="select" value={m.schedule} onChange={setF('schedule')}>{SCHEDULES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
        </Field>
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <Field label="GST rate" hint="Check with your accountant" className="grow">
            <select className="select" value={m.gstRate} onChange={setF('gstRate')}>{GST_SLABS.map((g) => <option key={g} value={g}>{g}%</option>)}</select>
          </Field>
          <Field label="HSN code" className="grow">
            <input className="input mono" value={m.hsn} onChange={setF('hsn')} />
          </Field>
        </div>
        <Field label="Reorder level" required error={errors.minStock} hint={`Low-stock alert at or below this many ${m.unit}s`}>
          <input className="input num" inputMode="numeric" value={m.minStock} onChange={setF('minStock')} aria-invalid={!!errors.minStock} />
        </Field>
        <Field label="Barcode">
          <input className="input mono" value={m.barcode} onChange={setF('barcode')} placeholder="Scan or type" />
        </Field>
        <Field label="Default supplier">
          <select className="select" value={m.supplierId} onChange={setF('supplierId')}>{state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </Field>
        <label className="checkbox" style={{ alignSelf: 'end', paddingBottom: 8 }}>
          <input type="checkbox" checked={m.coldChain} onChange={setF('coldChain')} />
          <span>Needs cold storage (2–8 °C)</span>
        </label>

        {!editing && (
          <>
            <div className="form-section-title row-between">
              <h4 className="caps">First batch</h4>
              <label className="checkbox"><input type="checkbox" checked={withBatch} onChange={(e) => setWithBatch(e.target.checked)} /><span>I have stock to add now</span></label>
            </div>
            {withBatch && <BatchFields b={b} set={setBF} errors={errors.batch || {}} suppliers={state.suppliers} />}
          </>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function ReceiveStockModal({ medicineId, onClose }) {
  const { state, actions } = useStore();
  const toast = useToast();
  const [medId, setMedId] = useState(medicineId || '');
  const [q, setQ] = useState('');
  const med = state.medicines.find((m) => m.id === medId);
  const [b, setB] = useState(() => {
    const base = emptyBatch(med?.supplierId || state.suppliers[0]?.id || '');
    const last = med ? [...med.batches].sort((a, c) => new Date(c.receivedAt) - new Date(a.receivedAt))[0] : null;
    return last ? { ...base, mrp: last.mrp ?? '', sellingPrice: last.sellingPrice ?? '', purchasePrice: last.purchasePrice ?? '' } : base;
  });
  const [errors, setErrors] = useState({});
  const results = useMemo(() => (q ? searchMedicines(state.medicines, q).slice(0, 6) : []), [q, state.medicines]);
  const setBF = (k) => (e) => setB((x) => ({ ...x, [k]: e.target.value, ...(k === 'mrp' && (!x.sellingPrice || x.sellingPrice === x.mrp) ? { sellingPrice: e.target.value } : {}) }));
  const existing = med?.batches.find((x) => x.batchNo.toLowerCase() === b.batchNo.trim().toLowerCase());

  const pickMed = (m) => {
    setMedId(m.id);
    const last = [...m.batches].sort((a, c) => new Date(c.receivedAt) - new Date(a.receivedAt))[0];
    setB((x) => ({ ...x, supplierId: m.supplierId, mrp: last?.mrp ?? '', sellingPrice: last?.sellingPrice ?? '', purchasePrice: last?.purchasePrice ?? '' }));
    setQ('');
  };

  const submit = (e) => {
    e.preventDefault();
    if (!med) {
      setErrors({ med: 'Choose the medicine you received.' });
      return;
    }
    const be = batchErrors(b);
    setErrors(be);
    if (Object.keys(be).length) return;
    const nb = toBatch(b);
    const res = actions.receiveStock({ medicineId: med.id, ...nb });
    toast.success('Stock received', `${nb.qty} ${med.unit}s of ${med.name} · batch ${nb.batchNo}${res.merged ? ' (added to existing batch)' : ''}`);
    onClose();
  };

  return (
    <Modal
      size="lg"
      title="Receive stock"
      description="Record a delivery against a supplier invoice. Each batch keeps its own expiry and prices."
      icon={<span className="modal-icon"><Truck /></span>}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="recv-form">Add to inventory</button>
        </>
      }
    >
      <form id="recv-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label="Medicine" required error={errors.med} className="span-2">
          {med ? (
            <div className="picked-med">
              <div className="grow">
                <div className="strong">{med.name}</div>
                <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>{med.brand} · {med.pack} · {med.batches.length} batches on record</div>
              </div>
              {!medicineId && <button type="button" className="btn btn-sm" onClick={() => setMedId('')}>Change</button>}
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              <input className="input" placeholder="Search by name, brand or composition" value={q} onChange={(e) => setQ(e.target.value)} data-autofocus />
              {results.length > 0 && (
                <div className="popover" style={{ left: 0, right: 0, top: 38 }}>
                  {results.map((m) => (
                    <button type="button" key={m.id} className="menu-item" onClick={() => pickMed(m)}>
                      <span className="grow"><span className="strong" style={{ fontWeight: 500 }}>{m.name}</span> <span className="subtle">· {m.brand}</span></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Field>
        {existing && (
          <div className="callout callout-info span-2">
            <PackagePlus />
            <span>Batch <strong className="mono">{existing.batchNo}</strong> already exists with {existing.qty} in stock. The quantity will be added to it and its prices updated.</span>
          </div>
        )}
        <BatchFields b={b} set={setBF} errors={errors} suppliers={state.suppliers} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function AdjustBatchModal({ med, batch, onClose }) {
  const { actions } = useStore();
  const toast = useToast();
  const [qty, setQty] = useState(String(batch.qty));
  const [reason, setReason] = useState('Physical count');
  const n = parseInt(qty, 10);
  const err = !(n >= 0) ? 'Enter 0 or more.' : null;
  const delta = n - batch.qty;
  return (
    <Modal
      size="sm"
      title={`Adjust batch ${batch.batchNo}`}
      description={`${med.name} · currently ${batch.qty} ${med.unit}s`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!!err || delta === 0} onClick={() => { actions.adjustBatch(med.id, batch.id, n, reason); toast.success('Stock adjusted', `${batch.batchNo}: ${batch.qty} → ${n}`); onClose(); }}>
            Save adjustment
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <Field label="Counted quantity" error={err} hint={!err && delta ? `${delta > 0 ? '+' : ''}${delta} ${med.unit}s will be recorded in stock movements` : undefined}>
          <input className="input num" value={qty} inputMode="numeric" onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} data-autofocus />
        </Field>
        <Field label="Reason">
          <select className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>Physical count</option>
            <option>Damaged / broken</option>
            <option>Returned to supplier</option>
            <option>Customer return</option>
            <option>Data entry correction</option>
          </select>
        </Field>
      </div>
    </Modal>
  );
}

export { isoDate };
