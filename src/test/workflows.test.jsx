import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { generateDemoData } from '../services/mockData';
import { daysToExpiry, fefoBatch, sellableBatches } from '../utils/inventory';

const KEY = 'medora:data:v1';
const read = () => JSON.parse(localStorage.getItem(KEY));
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 220)); });

async function openBilling(data) {
  if (data) localStorage.setItem(KEY, JSON.stringify(data));
  window.location.hash = '#/billing';
  render(<App />);
  await flush();
  return userEvent.setup();
}

describe('POS billing workflows', () => {
  let errors;
  beforeEach(() => {
    errors = [];
    vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.map(String).join(' ')));
  });
  afterEach(() => vi.restoreAllMocks());

  it('bills an OTC medicine with FEFO, decrements stock and saves a unique invoice', async () => {
    const data = generateDemoData();
    const med = data.medicines.find((m) => m.schedule === 'OTC' && sellableBatches(m).length >= 1 && sellableBatches(m).reduce((s, b) => s + b.qty, 0) > 5);
    const fefo = fefoBatch(med);
    const billsBefore = data.bills.length;
    const seqBefore = data.settings.nextInvoiceSeq;
    const user = await openBilling(data);

    const search = screen.getByRole('combobox', { name: 'Search medicines' });
    await user.type(search, med.brand);
    await user.keyboard('{Enter}');
    const row = document.querySelector('.pos-table tbody tr');
    expect(row).toBeTruthy();
    expect(row.textContent).toContain(med.name);
    expect(within(row).getByRole('combobox').value).toBe(fefo.id);

    // Add the same medicine again: quantity goes up on the same line.
    await user.type(search, med.brand);
    await user.keyboard('{Enter}');
    expect(document.querySelectorAll('.pos-table tbody tr')).toHaveLength(fefo.qty >= 2 ? 1 : 2);

    await user.click(screen.getByRole('radio', { name: /Cash/ }));
    const pay = document.querySelector('.pay-btn');
    expect(pay).not.toBeDisabled();
    await user.click(pay);
    await flush();

    expect(screen.getByText(/Stock has been updated/)).toBeInTheDocument();
    const after = read();
    expect(after.bills).toHaveLength(billsBefore + 1);
    const bill = after.bills[0];
    expect(bill.payment.method).toBe('cash');
    expect(new Set(after.bills.map((b) => b.invoiceNo)).size).toBe(after.bills.length);
    expect(after.settings.nextInvoiceSeq).toBe(seqBefore + 1);
    const sold = bill.items.reduce((s, i) => s + i.qty, 0);
    expect(sold).toBe(2);
    const medAfter = after.medicines.find((m) => m.id === med.id);
    const before = med.batches.reduce((s, b) => s + b.qty, 0);
    expect(medAfter.batches.reduce((s, b) => s + b.qty, 0)).toBe(before - 2);
    expect(after.movements.filter((m) => m.ref === bill.id && m.type === 'sale')).toHaveLength(bill.items.length);
    expect(errors).toEqual([]);
  });

  it('blocks prescription medicines until a patient, doctor and verification are given', async () => {
    const data = generateDemoData();
    const med = data.medicines.find((m) => m.schedule === 'H' && sellableBatches(m).length);
    const patient = data.patients[0];
    const user = await openBilling(data);

    await user.type(screen.getByRole('combobox', { name: 'Search medicines' }), med.brand);
    await user.keyboard('{Enter}');
    const pay = document.querySelector('.pay-btn');
    expect(pay).toBeDisabled();
    expect(screen.getByText(/can't go on a walk-in bill/)).toBeInTheDocument();

    await user.type(screen.getByRole('combobox', { name: 'Find patient' }), patient.mobile);
    await user.keyboard('{Enter}');
    expect(document.querySelector('.pos-patient.is-selected').textContent).toContain(patient.name);
    expect(pay).toBeDisabled();

    await user.type(screen.getByPlaceholderText('Dr. name'), 'Dr. Meera Patil');
    expect(pay).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /seen the original prescription/ }));
    expect(pay).not.toBeDisabled();
    await user.click(pay);
    await flush();
    const bill = read().bills[0];
    expect(bill.patientId).toBe(patient.id);
    expect(bill.rx.verified).toBe(true);
    expect(bill.rx.doctor).toBe('Dr. Meera Patil');
    expect(errors).toEqual([]);
  });

  it('refuses to oversell a batch', async () => {
    const data = generateDemoData();
    const med = data.medicines.find((m) => m.schedule === 'OTC' && sellableBatches(m).length === 1);
    const user = await openBilling(data);
    await user.type(screen.getByRole('combobox', { name: 'Search medicines' }), med.brand);
    await user.keyboard('{Enter}');
    const qtyInput = screen.getByRole('textbox', { name: `Quantity of ${med.name}` });
    fireEvent.change(qtyInput, { target: { value: String(fefoBatch(med).qty + 5) } });
    await flush();
    expect(document.querySelector('.pos-table tr.has-error')).toBeTruthy();
    expect(document.querySelector('.pay-btn')).toBeDisabled();
    const billsBefore = read().bills.length;
    await user.keyboard('{F9}');
    await flush();
    expect(read().bills.length).toBe(billsBefore);
  });

  it('never offers an expired batch, even in the manual batch picker', async () => {
    const data = generateDemoData();
    let med = data.medicines.find((m) => m.batches.some((b) => b.qty > 0 && daysToExpiry(b) < 0) && sellableBatches(m).length);
    if (!med) {
      med = data.medicines.find((m) => m.schedule === 'OTC' && sellableBatches(m).length);
      med.batches.push({ ...med.batches[0], id: 'bat_expired_test', batchNo: 'EXP0001', qty: 9, expDate: new Date(Date.now() - 5 * 86400000).toISOString() });
    }
    const user = await openBilling(data);
    const search = screen.getByRole('combobox', { name: 'Search medicines' });
    await user.type(search, med.brand);
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    const dialog = await screen.findByRole('dialog');
    const expiredOpt = within(dialog).getByText(/Expired · can't be sold/).closest('label');
    expect(expiredOpt.className).toContain('is-disabled');
    expect(within(expiredOpt).getByRole('radio')).toBeDisabled();
  });

  it('registers a new patient from the POS and keeps their bill history', async () => {
    const user = await openBilling(generateDemoData());
    await user.type(screen.getByRole('combobox', { name: 'Find patient' }), 'Anaya Kulkarni');
    await user.click(screen.getByText(/as a new patient/i));
    const dialog = await screen.findByRole('dialog');
    const mob = within(dialog).getByLabelText(/Mobile/i);
    await user.type(mob, '9812345670');
    await user.click(within(dialog).getByRole('button', { name: /Register|Save|Add/ }));
    await flush();
    expect(document.querySelector('.pos-patient.is-selected').textContent).toContain('Anaya Kulkarni');
    const p = read().patients.find((x) => x.name === 'Anaya Kulkarni');
    expect(p.mobile).toBe('9812345670');
  });
});

describe('inventory and expiry workflows', () => {
  it('receives stock into a new batch and records the purchase', async () => {
    const data = generateDemoData();
    localStorage.setItem(KEY, JSON.stringify(data));
    const med = data.medicines[0];
    window.location.hash = `#/inventory/${med.id}`;
    render(<App />);
    await flush();
    const user = userEvent.setup();
    await user.click(within(document.querySelector('.drawer')).getByRole('button', { name: /Receive stock/ }));
    const dialog = await screen.findByRole('dialog', { name: /Receive stock/i });
    const batchNo = within(dialog).getByLabelText(/Batch number/i);
    await user.clear(batchNo);
    await user.type(batchNo, 'TST2026');
    const qty = within(dialog).getByLabelText(/Quantity received/i);
    await user.clear(qty);
    await user.type(qty, '40');
    const exp = within(dialog).getByLabelText(/Expiry date/i);
    const d = new Date(Date.now() + 400 * 86400000);
    const v = exp.type === 'month' ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10);
    fireEvent.change(exp, { target: { value: v } });
    await user.click(within(dialog).getByRole('button', { name: /Add to inventory/ }));
    await flush();
    const after = read();
    const m = after.medicines.find((x) => x.id === med.id);
    const b = m.batches.find((x) => x.batchNo === 'TST2026');
    expect(b.qty).toBe(40);
    expect(after.purchases[0].items[0].batchNo).toBe('TST2026');
  });

  it('writes off an expired batch from the expiry screen', async () => {
    const data = generateDemoData();
    const med = data.medicines[2];
    med.batches.push({ ...med.batches[0], id: 'bat_x', batchNo: 'OLD999', qty: 6, expDate: new Date(Date.now() - 10 * 86400000).toISOString() });
    localStorage.setItem(KEY, JSON.stringify(data));
    window.location.hash = '#/expiry';
    render(<App />);
    await flush();
    const user = userEvent.setup();
    const row = screen.getByText('OLD999').closest('tr');
    await user.click(within(row).getByRole('button', { name: /Write off/ }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Write off' }));
    await flush();
    const b = read().medicines.find((m) => m.id === med.id).batches.find((x) => x.id === 'bat_x');
    expect(b.qty).toBe(0);
    expect(read().movements[0]).toMatchObject({ type: 'writeoff', qty: -6 });
  });
});
