import { createPortal } from 'react-dom';
import { CheckCircle2, Printer, ShieldCheck, User } from 'lucide-react';
import { useStore } from '../../services/store';
import { Modal } from '../../components/ui/Modal';
import { fmtDateTime, fmtExpiry, fmtMobile, inr, num } from '../../utils/format';
import { lineAmounts, paymentLabel } from '../../utils/billing';

/** The tax invoice / receipt. Same markup on screen and on paper. */
export function InvoiceDocument({ bill, settings }) {
  const t = bill.totals;
  return (
    <div className="invoice">
      <header className="invoice-head">
        <div>
          <div className="invoice-store">{settings.storeName}</div>
          <div className="invoice-meta">{settings.tagline}</div>
          <div className="invoice-meta">{settings.address}</div>
          <div className="invoice-meta">Ph {settings.phone} · GSTIN {settings.gstin}</div>
          <div className="invoice-meta">DL No. {settings.dlNumbers}</div>
        </div>
        <div className="invoice-title">
          <div>TAX INVOICE</div>
          <div className="mono">{bill.invoiceNo}</div>
          <div className="invoice-meta">{fmtDateTime(bill.createdAt)}</div>
        </div>
      </header>
      <div className="invoice-party">
        <div>
          <div className="invoice-label">Billed to</div>
          <div className="strong">{bill.patientName}</div>
          {bill.patientMobile && <div className="invoice-meta">{fmtMobile(bill.patientMobile)}</div>}
        </div>
        {bill.rx && (
          <div style={{ textAlign: 'right' }}>
            <div className="invoice-label">Prescribed by</div>
            <div className="strong">{bill.rx.doctor}</div>
            {bill.rx.regNo && <div className="invoice-meta">Reg. {bill.rx.regNo}</div>}
          </div>
        )}
      </div>
      <table className="invoice-table">
        <thead>
          <tr>
            <th style={{ width: 22 }}>#</th>
            <th>Item</th>
            <th>Batch / Exp</th>
            <th className="num">Qty</th>
            <th className="num">Rate</th>
            <th className="num">Disc</th>
            <th className="num">GST</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((it, i) => {
            const a = lineAmounts(it);
            return (
              <tr key={i}>
                <td className="num">{i + 1}</td>
                <td>
                  <div className="strong">{it.name}</div>
                  <div className="invoice-meta">{it.brand}{it.schedule && it.schedule !== 'OTC' ? ` · Sch ${it.schedule}` : ''}{it.hsn ? ` · HSN ${it.hsn}` : ''}</div>
                </td>
                <td><span className="mono">{it.batchNo}</span><div className="invoice-meta">{fmtExpiry(it.expDate)}</div></td>
                <td className="num">{it.qty}</td>
                <td className="num">{inr(it.unitPrice)}</td>
                <td className="num">{it.discountPct ? `${it.discountPct}%` : '—'}</td>
                <td className="num">{it.gstRate}%</td>
                <td className="num strong">{inr(a.net)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="invoice-foot">
        <div className="invoice-gst">
          <div className="invoice-label">GST summary (prices include GST)</div>
          <table>
            <thead><tr><th>Rate</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th></tr></thead>
            <tbody>
              {t.gstBreakup.map((g) => (
                <tr key={g.rate}>
                  <td>{g.rate}%</td>
                  <td className="num">{inr(g.taxable)}</td>
                  <td className="num">{inr(g.gst / 2)}</td>
                  <td className="num">{inr(g.gst / 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="invoice-totals">
          <div><dt>Items / Qty</dt><dd className="num">{t.items} / {num(t.qty)}</dd></div>
          <div><dt>Gross (MRP-based)</dt><dd className="num">{inr(t.gross)}</dd></div>
          {t.discount > 0 && <div><dt>Discount</dt><dd className="num">− {inr(t.discount)}</dd></div>}
          <div><dt>Taxable value</dt><dd className="num">{inr(t.taxable)}</dd></div>
          <div><dt>GST included</dt><dd className="num">{inr(t.gst)}</dd></div>
          {t.roundOff !== 0 && <div><dt>Round off</dt><dd className="num">{t.roundOff > 0 ? '+' : '−'} {inr(Math.abs(t.roundOff))}</dd></div>}
          <div className="grand"><dt>Total paid</dt><dd className="num">{inr(t.total)}</dd></div>
          <div><dt>Payment</dt><dd>{paymentLabel(bill.payment.method)}{bill.payment.reference ? ` · ${bill.payment.reference}` : ''}</dd></div>
          {bill.payment.method === 'cash' && bill.payment.tendered > t.total && (
            <div><dt>Cash received / change</dt><dd className="num">{inr(bill.payment.tendered)} / {inr(bill.payment.tendered - t.total)}</dd></div>
          )}
        </dl>
      </div>
      <footer className="invoice-footer">
        <p>{settings.receiptFooter}</p>
        <div className="invoice-sign">
          <div>Pharmacist: {bill.cashier}</div>
          <div className="invoice-meta">Reg. {settings.pharmacistReg}</div>
        </div>
      </footer>
    </div>
  );
}

/** Renders the invoice into a print-only layer and opens the print dialog. */
export function PrintLayer({ bill, settings }) {
  return createPortal(
    <div className="print-area" aria-hidden>
      <InvoiceDocument bill={bill} settings={settings} />
    </div>,
    document.body
  );
}

export function printNow() {
  // Let the portal mount before printing.
  setTimeout(() => window.print(), 60);
}

export function BillDetails({ bill, onClose, go, success }) {
  const { state } = useStore();
  return (
    <Modal
      size="lg"
      onClose={onClose}
      icon={success ? <span className="success-icon"><CheckCircle2 /></span> : null}
      title={success ? 'Payment recorded' : bill.invoiceNo}
      description={success ? `${bill.invoiceNo} · ${inr(bill.totals.total)} by ${paymentLabel(bill.payment.method)}. Stock has been updated.` : `${fmtDateTime(bill.createdAt)} · ${bill.patientName}`}
      footer={
        <>
          {bill.patientId && go && (
            <button className="btn left" onClick={() => { onClose(); go(`patients/${bill.patientId}`); }}>
              <User /> Patient history
            </button>
          )}
          {bill.rx?.verified && <span className="badge badge-success left" style={!bill.patientId || !go ? {} : { marginLeft: 0, marginRight: 'auto' }}><ShieldCheck /> Rx verified</span>}
          <button className="btn" onClick={onClose}>{success ? 'Done' : 'Close'}</button>
          <button className="btn btn-primary" onClick={printNow} data-autofocus>
            <Printer /> Print receipt
          </button>
        </>
      }
    >
      <div className="invoice-preview">
        <InvoiceDocument bill={bill} settings={state.settings} />
      </div>
      <PrintLayer bill={bill} settings={state.settings} />
    </Modal>
  );
}
