import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Field } from '../../components/ui/Field';
import { useStore } from '../../services/store';
import { useToast } from '../../components/ui/Toast';

const EMPTY = { name: '', mobile: '', address: '', age: '', gender: '', allergies: '' };

/** Register or edit a patient. Mobile number is the unique key at the counter. */
export function PatientFormModal({ initial, onClose, onSaved, prefill }) {
  const { actions } = useStore();
  const toast = useToast();
  const editing = !!initial?.id;
  const [f, setF] = useState(() => ({ ...EMPTY, ...prefill, ...initial, age: initial?.age ?? prefill?.age ?? '' }));
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = (e) => {
    e?.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = 'Enter the patient’s name.';
    const digits = String(f.mobile).replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(digits)) er.mobile = 'Enter a 10-digit Indian mobile number.';
    if (f.age !== '' && (Number(f.age) < 0 || Number(f.age) > 120)) er.age = 'Age should be between 0 and 120.';
    setErrors(er);
    if (Object.keys(er).length) return;
    const data = { name: f.name.trim(), mobile: digits, address: f.address.trim(), age: f.age === '' ? null : Number(f.age), gender: f.gender, allergies: f.allergies.trim() };
    if (editing) {
      actions.updatePatient(initial.id, data);
      toast.success('Patient updated', data.name);
      onSaved?.({ ...initial, ...data });
      onClose();
      return;
    }
    const res = actions.addPatient(data);
    if (!res.ok) {
      setErrors({ mobile: res.error });
      return;
    }
    toast.success('Patient registered', `${res.patient.name} can now be selected on bills.`);
    onSaved?.(res.patient);
    onClose();
  };

  return (
    <Modal
      title={editing ? 'Edit patient' : 'Register new patient'}
      description={editing ? undefined : 'Name and mobile are enough to start billing. Add the rest when you have it.'}
      onClose={onClose}
      icon={!editing ? <span className="modal-icon"><UserPlus /></span> : null}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="patient-form">{editing ? 'Save changes' : 'Register patient'}</button>
        </>
      }
    >
      <form id="patient-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label="Full name" required error={errors.name} className="span-2" htmlFor="pf-name">
          <input id="pf-name" className="input" value={f.name} onChange={set('name')} autoComplete="off" data-autofocus={!prefill?.mobile || undefined} aria-invalid={!!errors.name} />
        </Field>
        <Field label="Mobile number" required error={errors.mobile} htmlFor="pf-mobile">
          <div className="input-wrap">
            <span className="input-prefix-text">+91</span>
            <input id="pf-mobile" className="input num" style={{ paddingLeft: 40 }} inputMode="numeric" maxLength={11} value={f.mobile} onChange={set('mobile')} aria-invalid={!!errors.mobile} />
          </div>
        </Field>
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <Field label="Age" error={errors.age} htmlFor="pf-age" className="grow">
            <input id="pf-age" className="input num" inputMode="numeric" value={f.age ?? ''} onChange={set('age')} aria-invalid={!!errors.age} />
          </Field>
          <Field label="Gender" htmlFor="pf-gender" className="grow">
            <select id="pf-gender" className="select" value={f.gender} onChange={set('gender')}>
              <option value="">—</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
          </Field>
        </div>
        <Field label="Address" className="span-2" htmlFor="pf-address">
          <input id="pf-address" className="input" value={f.address} onChange={set('address')} />
        </Field>
        <Field label="Known allergies" hint="Shown as a warning whenever this patient is billed." className="span-2" htmlFor="pf-allergy">
          <input id="pf-allergy" className="input" value={f.allergies} onChange={set('allergies')} placeholder="e.g. Penicillin, Sulfa drugs" />
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
