import { useState } from 'react';
import { Database, Download, FileText, Laptop, Moon, RotateCcw, Save, ShieldCheck, Store, Sun, Upload } from 'lucide-react';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';
import { useTheme } from '../../hooks/useTheme';
import { ConfirmDialog } from '../../components/ui/Modal';
import { Field, Segmented, Switch } from '../../components/ui/Field';
import { formatInvoiceNo } from '../../utils/billing';
import { inr, num, pluralize } from '../../utils/format';
import { removeStore } from '../../utils/storage';

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export default function Settings() {
  const { state, actions } = useStore();
  const toast = useToast();
  const theme = useTheme();
  const [f, setF] = useState(state.settings);
  const [reset, setReset] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const errors = {};
  if (!f.storeName.trim()) errors.storeName = 'Enter the store name.';
  if (f.gstin && !GSTIN_RE.test(f.gstin.toUpperCase())) errors.gstin = 'GSTIN should be 15 characters, like 27ABCDE1234F1Z5.';
  if (!/^[A-Z0-9-]{1,8}$/i.test(f.invoicePrefix)) errors.invoicePrefix = 'Use 1 to 8 letters, digits or hyphens.';
  const days = Number(f.expirySoonDays);
  if (!(days >= 7 && days <= 365)) errors.expirySoonDays = 'Choose between 7 and 365 days.';
  const disc = Number(f.defaultDiscountPct);
  if (!(disc >= 0 && disc <= 30)) errors.defaultDiscountPct = 'Keep between 0% and 30%.';
  const ok = Object.keys(errors).length === 0;
  const dirty = JSON.stringify(f) !== JSON.stringify(state.settings);

  const save = (e) => {
    e?.preventDefault();
    if (!ok) { toast.error('Check the highlighted fields'); return; }
    actions.updateSettings({ ...f, gstin: f.gstin.toUpperCase(), invoicePrefix: f.invoicePrefix.toUpperCase(), expirySoonDays: days, defaultDiscountPct: disc, nextInvoiceSeq: state.settings.nextInvoiceSeq });
    toast.success('Settings saved');
  };

  const toggle = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); actions.updateSettings({ [k]: v }); };

  const exportJson = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([actions.exportData()], { type: 'application/json' }));
    a.download = `medora-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast.success('Backup downloaded', 'A JSON copy of everything stored in this browser.');
  };

  return (
    <div className="page page-narrow">
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p>Store details print on every invoice. Changes apply to new bills only.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={save} disabled={!dirty}><Save /> Save changes</button>
        </div>
      </div>

      <form onSubmit={save} className="stack" style={{ gap: 16 }}>
        <section className="panel">
          <div className="panel-header"><h3><Store size={15} /> Store details</h3></div>
          <div className="panel-body form-grid">
            <Field label="Store name" required error={errors.storeName}><input className="input" value={f.storeName} onChange={set('storeName')} /></Field>
            <Field label="Tagline"><input className="input" value={f.tagline || ''} onChange={set('tagline')} /></Field>
            <Field label="Address" className="span-2"><textarea className="textarea" rows={2} value={f.address} onChange={set('address')} /></Field>
            <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
            <Field label="GSTIN" error={errors.gstin}><input className="input mono" value={f.gstin} onChange={set('gstin')} maxLength={15} style={{ textTransform: 'uppercase' }} /></Field>
            <Field label="Drug licence numbers" hint="Form 20 / 21 licence numbers, as printed on invoices" className="span-2"><input className="input mono" value={f.dlNumbers} onChange={set('dlNumbers')} /></Field>
            <Field label="Registered pharmacist"><input className="input" value={f.pharmacistName} onChange={set('pharmacistName')} /></Field>
            <Field label="Pharmacist registration no."><input className="input mono" value={f.pharmacistReg} onChange={set('pharmacistReg')} /></Field>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><h3><FileText size={15} /> Invoices</h3></div>
          <div className="panel-body form-grid">
            <Field label="Invoice prefix" error={errors.invoicePrefix} hint={!errors.invoicePrefix ? `Next invoice: ${formatInvoiceNo(f.invoicePrefix.toUpperCase() || 'MED', state.settings.nextInvoiceSeq)}` : null}>
              <input className="input mono" value={f.invoicePrefix} onChange={set('invoicePrefix')} maxLength={8} style={{ textTransform: 'uppercase' }} />
            </Field>
            <Field label="Default bill discount" error={errors.defaultDiscountPct} hint="Applied to new bills; can be changed per bill">
              <div className="input-wrap"><input className="input num" type="number" min="0" max="30" step="0.5" value={f.defaultDiscountPct} onChange={set('defaultDiscountPct')} /><span className="input-suffix input-prefix-text">%</span></div>
            </Field>
            <Field label="Receipt footer" className="span-2"><textarea className="textarea" rows={2} value={f.receiptFooter} onChange={set('receiptFooter')} /></Field>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><h3><ShieldCheck size={15} /> Dispensing rules</h3></div>
          <div className="panel-body stack" style={{ gap: 0 }}>
            <div className="setting-row">
              <div>
                <div className="strong">Require prescription check</div>
                <div className="subtle">Schedule H, H1 and X medicines need a registered patient, doctor name and a verified prescription before the bill can be completed.</div>
              </div>
              <Switch checked={!!f.requireRxVerification} onChange={toggle('requireRxVerification')} label="Require prescription check" />
            </div>
            <div className="setting-row">
              <div>
                <div className="strong">Allow choosing a batch manually</div>
                <div className="subtle">Billing always picks the earliest-expiring batch first. Turn this off to stop staff changing it. Expired batches are always blocked.</div>
              </div>
              <Switch checked={!!f.allowManualBatch} onChange={toggle('allowManualBatch')} label="Allow choosing a batch manually" />
            </div>
            <div className="setting-row">
              <div>
                <div className="strong">Expiry warning window</div>
                <div className="subtle">Batches expiring within this many days are flagged on the dashboard, inventory and billing.</div>
                {errors.expirySoonDays && <div className="field-error">{errors.expirySoonDays}</div>}
              </div>
              <div className="input-wrap" style={{ width: 130 }}><input className="input num" type="number" min="7" max="365" value={f.expirySoonDays} onChange={set('expirySoonDays')} aria-label="Expiry warning days" /><span className="input-suffix input-prefix-text">days</span></div>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><h3><Sun size={15} /> Appearance</h3></div>
          <div className="panel-body setting-row" style={{ border: 0 }}>
            <div>
              <div className="strong">Theme</div>
              <div className="subtle">System follows your device setting. Also available from the header.</div>
            </div>
            <Segmented value={theme.mode} onChange={theme.setMode} label="Theme" options={[{ value: 'light', label: 'Light', icon: Sun }, { value: 'dark', label: 'Dark', icon: Moon }, { value: 'system', label: 'System', icon: Laptop }]} />
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><h3><Database size={15} /> Data</h3></div>
          <div className="panel-body">
            <div className="callout callout-info" style={{ marginBottom: 14 }}>
              <Database />
              <div>This is a demo. Everything is saved only in this browser&apos;s local storage, so clearing site data or using another device starts fresh. No payment is processed and nothing is sent to a server.</div>
            </div>
            <div className="data-counts">
              <span><strong className="num">{num(state.medicines.length)}</strong> medicines</span>
              <span><strong className="num">{num(state.patients.length)}</strong> patients</span>
              <span><strong className="num">{num(state.bills.length)}</strong> bills ({inr(state.bills.reduce((a, b) => a + b.totals.total, 0))})</span>
              <span><strong className="num">{num(state.suppliers.length)}</strong> suppliers</span>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={exportJson}><Download /> Download backup</button>
              <button type="button" className="btn btn-danger-ghost" onClick={() => setReset(true)}><RotateCcw /> Reset demo data</button>
              <span hidden><Upload /></span>
            </div>
          </div>
        </section>
        <button type="submit" hidden />
      </form>

      {reset && (
        <ConfirmDialog
          title="Reset to fresh demo data?"
          description={`This replaces all ${pluralize(state.bills.length, 'bill')}, stock changes, patients and settings in this browser with a new demo set. Download a backup first if you want to keep anything.`}
          confirmLabel="Reset data"
          danger
          onClose={() => setReset(false)}
          onConfirm={() => { actions.resetDemo(); removeStore('medora:draft', 'session'); setReset(false); toast.success('Demo data reset'); setTimeout(() => window.location.reload(), 300); }}
        />
      )}
    </div>
  );
}
