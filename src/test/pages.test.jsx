import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import App from '../App';

const PAGES = ['dashboard', 'billing', 'inventory', 'patients', 'expiry', 'reports', 'reports?tab=bills', 'reports?tab=patients', 'reports?tab=inventory', 'suppliers', 'settings'];

describe('every screen renders without errors', () => {
  let errors;
  beforeEach(() => {
    errors = [];
    vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.map(String).join(' ')));
  });
  afterEach(() => vi.restoreAllMocks());

  for (const p of PAGES) {
    it(p, async () => {
      window.location.hash = `#/${p}`;
      render(<App />);
      await act(async () => {});
      expect(document.querySelector('.content')).toBeTruthy();
      expect(screen.getAllByRole('heading').length).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    });
  }

  it('opens a medicine drawer and a patient drawer', async () => {
    window.location.hash = '#/inventory';
    render(<App />);
    await act(async () => {});
    const firstRow = document.querySelector('.table.interactive tbody tr');
    await act(async () => firstRow.click());
    expect(document.querySelector('.drawer')).toBeTruthy();
    expect(screen.getByText(/Next to sell \(FEFO\)/)).toBeInTheDocument();
    await act(async () => { window.location.hash = '#/patients'; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    const pRow = document.querySelector('.table.interactive tbody tr');
    await act(async () => pRow.click());
    expect(screen.getByText(/Billing history/)).toBeInTheDocument();
    expect(errors).toEqual([]);
  });
});
