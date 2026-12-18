import { ShieldAlert, Snowflake } from 'lucide-react';
import { EXPIRY, STOCK } from '../../utils/inventory';

export function StockBadge({ status }) {
  if (status === STOCK.OUT) return <span className="badge badge-danger badge-dot">Out of stock</span>;
  if (status === STOCK.LOW) return <span className="badge badge-warning badge-dot">Low stock</span>;
  return <span className="badge badge-success badge-dot">In stock</span>;
}

export function ExpiryBadge({ status, days }) {
  if (status === EXPIRY.EXPIRED) return <span className="badge badge-danger">Expired{days != null ? ` · ${Math.abs(days)}d ago` : ''}</span>;
  if (status === EXPIRY.SOON) return <span className="badge badge-warning">Expiring soon{days != null ? ` · ${days}d` : ''}</span>;
  return <span className="badge">Safe</span>;
}

const RX_TIPS = {
  H: 'Schedule H: sell only against a prescription',
  H1: 'Schedule H1: prescription required; record in the H1 register',
  X: 'Schedule X: prescription required; retain a copy',
};

export function RxBadge({ schedule, withLabel }) {
  if (!schedule || schedule === 'OTC') return null;
  return (
    <span className="badge badge-rx tip" data-tip={RX_TIPS[schedule]} aria-label={RX_TIPS[schedule]}>
      {withLabel && <ShieldAlert />}
      Rx{schedule !== 'H' ? ` ${schedule}` : ''}
    </span>
  );
}

export function ColdBadge() {
  return (
    <span className="badge badge-info badge-square tip" data-tip="Store at 2–8 °C">
      <Snowflake /> Cold
    </span>
  );
}
