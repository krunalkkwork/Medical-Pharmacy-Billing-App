// Application state. A single reducer owns medicines, batches, bills and the
// stock ledger so a sale and its stock deduction always happen together.
// Data is kept in this browser's localStorage only: there is no server.
import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { DEFAULT_SETTINGS, generateDemoData, uid } from './mockData';
import { billTotals, formatInvoiceNo } from '../utils/billing';
import { daysToExpiry, requiresRx } from '../utils/inventory';
import { round2 } from '../utils/format';
import { readStore } from '../utils/storage';

const STORAGE_KEY = 'medora:data:v1';

function load() {
  try {
    const raw = readStore(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data?.version === 1) return { ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings } };
    }
  } catch {
    /* fall through to demo data */
  }
  return generateDemoData();
}

function mapMed(state, id, fn) {
  return { ...state, medicines: state.medicines.map((m) => (m.id === id ? fn(m) : m)) };
}

function reducer(state, action) {
  const now = new Date().toISOString();
  switch (action.type) {
    case 'ADD_MEDICINE': {
      const { medicine, purchase, movements } = action;
      return {
        ...state,
        medicines: [medicine, ...state.medicines],
        purchases: purchase ? [purchase, ...state.purchases] : state.purchases,
        movements: [...(movements || []), ...state.movements],
      };
    }
    case 'UPDATE_MEDICINE':
      return mapMed(state, action.id, (m) => ({ ...m, ...action.patch, batches: m.batches }));
    case 'DELETE_MEDICINE':
      return { ...state, medicines: state.medicines.filter((m) => m.id !== action.id) };
    case 'RECEIVE_STOCK': {
      const { medicineId, batch, purchase, movement } = action;
      const next = mapMed(state, medicineId, (m) => {
        const existing = m.batches.find((b) => b.batchNo.toLowerCase() === batch.batchNo.toLowerCase());
        if (existing) {
          return { ...m, batches: m.batches.map((b) => (b === existing ? { ...b, qty: b.qty + batch.qty, purchasePrice: batch.purchasePrice, sellingPrice: batch.sellingPrice, mrp: batch.mrp } : b)) };
        }
        return { ...m, batches: [...m.batches, batch] };
      });
      return { ...next, purchases: [purchase, ...state.purchases], movements: [movement, ...state.movements] };
    }
    case 'ADJUST_BATCH': {
      const { medicineId, batchId, qty, reason, kind } = action;
      let delta = 0;
      const next = mapMed(state, medicineId, (m) => ({
        ...m,
        batches: m.batches.map((b) => {
          if (b.id !== batchId) return b;
          delta = qty - b.qty;
          return { ...b, qty };
        }),
      }));
      if (!delta) return next;
      return { ...next, movements: [{ id: uid('mov'), medicineId, batchId, type: kind || 'adjustment', qty: delta, reason, at: now }, ...state.movements] };
    }
    case 'COMMIT_BILL': {
      const { bill } = action;
      // Re-check stock inside the reducer so a stale screen can never oversell.
      for (const item of bill.items) {
        const med = state.medicines.find((m) => m.id === item.medicineId);
        const b = med?.batches.find((x) => x.id === item.batchId);
        if (!b || b.qty < item.qty || daysToExpiry(b) < 0) return state;
      }
      const dec = new Map();
      for (const it of bill.items) dec.set(it.batchId, (dec.get(it.batchId) || 0) + it.qty);
      return {
        ...state,
        medicines: state.medicines.map((m) =>
          m.batches.some((b) => dec.has(b.id)) ? { ...m, batches: m.batches.map((b) => (dec.has(b.id) ? { ...b, qty: b.qty - dec.get(b.id) } : b)) } : m
        ),
        bills: [bill, ...state.bills],
        movements: [...bill.items.map((it) => ({ id: uid('mov'), medicineId: it.medicineId, batchId: it.batchId, type: 'sale', qty: -it.qty, ref: bill.id, at: bill.createdAt })), ...state.movements],
        settings: { ...state.settings, nextInvoiceSeq: state.settings.nextInvoiceSeq + 1 },
      };
    }
    case 'ADD_PATIENT':
      return { ...state, patients: [action.patient, ...state.patients] };
    case 'UPDATE_PATIENT':
      return { ...state, patients: state.patients.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)) };
    case 'ADD_SUPPLIER':
      return { ...state, suppliers: [action.supplier, ...state.suppliers] };
    case 'UPDATE_SUPPLIER':
      return { ...state, suppliers: state.suppliers.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s)) };
    case 'DELETE_SUPPLIER':
      return { ...state, suppliers: state.suppliers.filter((s) => s.id !== action.id) };
    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'REPLACE':
      return action.data;
    default:
      return state;
  }
}

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, load);
  const ref = useRef(state);
  ref.current = state;

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        /* storage full or blocked: keep working in memory */
      }
    }, 150);
    return () => clearTimeout(t);
  }, [state]);

  // Save straight away if the tab is closed during the short write delay.
  useEffect(() => {
    const save = () => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ref.current)); } catch { /* ignore */ }
    };
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, []);

  const actions = useMemo(
    () => ({
      addMedicine(data, firstBatch) {
        const id = uid('med');
        const medicine = { ...data, id, createdAt: new Date().toISOString(), batches: [] };
        let purchase = null;
        const movements = [];
        if (firstBatch && firstBatch.qty > 0) {
          const batch = { ...firstBatch, id: uid('bat'), receivedAt: new Date().toISOString() };
          medicine.batches.push(batch);
          purchase = { id: uid('pur'), supplierId: batch.supplierId, supplierInvoice: firstBatch.supplierInvoice || '', date: batch.receivedAt, items: [{ medicineId: id, batchId: batch.id, batchNo: batch.batchNo, qty: batch.qty, purchasePrice: batch.purchasePrice }], total: round2(batch.qty * batch.purchasePrice) };
          movements.push({ id: uid('mov'), medicineId: id, batchId: batch.id, type: 'purchase', qty: batch.qty, ref: purchase.id, at: batch.receivedAt });
        }
        dispatch({ type: 'ADD_MEDICINE', medicine, purchase, movements });
        return medicine;
      },
      updateMedicine(id, patch) {
        dispatch({ type: 'UPDATE_MEDICINE', id, patch });
      },
      deleteMedicine(id) {
        dispatch({ type: 'DELETE_MEDICINE', id });
      },
      receiveStock({ medicineId, supplierId, supplierInvoice, batchNo, mfgDate, expDate, qty, purchasePrice, sellingPrice, mrp }) {
        const med = ref.current.medicines.find((m) => m.id === medicineId);
        const existing = med?.batches.find((b) => b.batchNo.toLowerCase() === batchNo.toLowerCase());
        const batchId = existing?.id || uid('bat');
        const at = new Date().toISOString();
        const batch = { id: batchId, batchNo, mfgDate, expDate, qty, purchasePrice, sellingPrice, mrp, supplierId, receivedAt: at };
        const purchase = { id: uid('pur'), supplierId, supplierInvoice, date: at, items: [{ medicineId, batchId, batchNo, qty, purchasePrice }], total: round2(qty * purchasePrice) };
        const movement = { id: uid('mov'), medicineId, batchId, type: 'purchase', qty, ref: purchase.id, at };
        dispatch({ type: 'RECEIVE_STOCK', medicineId, batch, purchase, movement });
        return { merged: !!existing };
      },
      adjustBatch(medicineId, batchId, qty, reason, kind) {
        dispatch({ type: 'ADJUST_BATCH', medicineId, batchId, qty, reason, kind });
      },
      /**
       * Validate a draft bill against current stock and commit it.
       * Returns { ok: true, bill } or { ok: false, error }.
       */
      completeBill(draft) {
        const s = ref.current;
        if (!draft.lines.length) return { ok: false, error: 'Add at least one medicine to the bill.' };
        const need = new Map();
        for (const l of draft.lines) {
          const med = s.medicines.find((m) => m.id === l.medicineId);
          const b = med?.batches.find((x) => x.id === l.batchId);
          if (!med || !b) return { ok: false, error: `${l.name}: batch no longer exists.` };
          if (daysToExpiry(b) < 0) return { ok: false, error: `${l.name} batch ${b.batchNo} has expired and can't be sold.` };
          if (!(l.qty > 0)) return { ok: false, error: `${l.name}: quantity must be at least 1.` };
          need.set(b.id, (need.get(b.id) || 0) + l.qty);
          if (need.get(b.id) > b.qty) return { ok: false, error: `${l.name}: only ${b.qty} left in batch ${b.batchNo}.` };
        }
        const rxNeeded = draft.lines.some((l) => requiresRx({ schedule: l.schedule }));
        if (rxNeeded && s.settings.requireRxVerification) {
          if (!draft.patient) return { ok: false, error: 'Prescription medicines need a registered patient on the bill.' };
          if (!draft.rx?.verified) return { ok: false, error: 'Verify the prescription before completing this bill.' };
          if (!draft.rx?.doctor?.trim()) return { ok: false, error: "Enter the prescribing doctor's name." };
        }
        const createdAt = new Date();
        let seq = s.settings.nextInvoiceSeq;
        let invoiceNo = formatInvoiceNo(s.settings.invoicePrefix, seq, createdAt);
        const taken = new Set(s.bills.map((b) => b.invoiceNo));
        while (taken.has(invoiceNo)) invoiceNo = formatInvoiceNo(s.settings.invoicePrefix, ++seq, createdAt);
        const items = draft.lines.map((l) => ({
          medicineId: l.medicineId, name: l.name, brand: l.brand, strength: l.strength, form: l.form, schedule: l.schedule,
          batchId: l.batchId, batchNo: l.batchNo, expDate: l.expDate,
          qty: l.qty, unitPrice: l.unitPrice, mrp: l.mrp, discountPct: Number(l.discountPct) || 0, gstRate: l.gstRate, hsn: l.hsn,
        }));
        const totals = billTotals(items, draft.extraDiscountPct);
        const bill = {
          id: uid('bill'),
          invoiceNo,
          patientId: draft.patient?.id || null,
          patientName: draft.patient?.name || 'Walk-in customer',
          patientMobile: draft.patient?.mobile || '',
          items,
          extraDiscountPct: Number(draft.extraDiscountPct) || 0,
          totals,
          payment: { ...draft.payment },
          rx: rxNeeded ? { ...draft.rx } : null,
          createdAt: createdAt.toISOString(),
          cashier: s.settings.pharmacistName,
          status: 'paid',
        };
        // Sequence may have skipped a taken number; keep settings in step.
        if (seq !== s.settings.nextInvoiceSeq) dispatch({ type: 'UPDATE_SETTINGS', patch: { nextInvoiceSeq: seq } });
        dispatch({ type: 'COMMIT_BILL', bill });
        return { ok: true, bill };
      },
      addPatient(data) {
        const mobile = String(data.mobile).replace(/\D/g, '');
        const dup = ref.current.patients.find((p) => p.mobile === mobile);
        if (dup) return { ok: false, error: `${dup.name} is already registered with this mobile number.`, existing: dup };
        const patient = { ...data, mobile, id: uid('pat'), createdAt: new Date().toISOString() };
        dispatch({ type: 'ADD_PATIENT', patient });
        return { ok: true, patient };
      },
      updatePatient(id, patch) {
        dispatch({ type: 'UPDATE_PATIENT', id, patch });
      },
      addSupplier(data) {
        const supplier = { ...data, id: uid('sup'), createdAt: new Date().toISOString() };
        dispatch({ type: 'ADD_SUPPLIER', supplier });
        return supplier;
      },
      updateSupplier(id, patch) {
        dispatch({ type: 'UPDATE_SUPPLIER', id, patch });
      },
      deleteSupplier(id) {
        dispatch({ type: 'DELETE_SUPPLIER', id });
      },
      updateSettings(patch) {
        dispatch({ type: 'UPDATE_SETTINGS', patch });
      },
      resetDemo() {
        dispatch({ type: 'REPLACE', data: generateDemoData() });
      },
      exportData() {
        return JSON.stringify(ref.current, null, 2);
      },
    }),
    []
  );

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
