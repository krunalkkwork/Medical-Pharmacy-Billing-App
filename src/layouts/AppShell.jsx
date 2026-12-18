import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Bell, CalendarClock, ChevronsLeft, ChevronsRight, CornerDownLeft, FlaskConical,
  Laptop, LogOut, Menu, Moon, PackageX, Plus, Search, Sun, User, UserPlus, X,
} from 'lucide-react';
import { NAV, pageTitle } from '../constants/navigation';
import { useStore } from '../services/store';
import { useAlerts } from '../hooks/useAlerts';
import { modKey, useHotkeys } from '../hooks/useHotkeys';
import { Kbd } from '../components/ui/Field';
import { cx, fmtExpiry, fmtMobile, initials, inr } from '../utils/format';
import { searchMedicines, sellableQty } from '../utils/inventory';
import { readStore, writeStore } from '../utils/storage';

function Sidebar({ route, go, collapsed, setCollapsed, alerts, onNavigate }) {
  const { state } = useStore();
  const counts = {
    inventory: alerts.low.length + alerts.out.length,
    expiry: alerts.expired.length + alerts.expiring.filter((e) => e.days <= 30).length,
  };
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden>
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" /></svg>
        </div>
        <div className="brand-text grow" style={{ minWidth: 0 }}>
          <div className="brand-name">Medora</div>
          <div className="brand-store truncate">{state.settings.storeName}</div>
        </div>
      </div>
      <nav className="sidebar-nav">
        <button
          className="btn btn-primary nav-cta tip tip-right"
          data-tip={collapsed ? 'New bill (F2)' : undefined}
          onClick={() => { go('billing'); onNavigate(); }}
        >
          <Plus />
          <span className="nav-label">New bill</span>
          <Kbd>F2</Kbd>
        </button>
        {NAV.filter((n) => n.id !== 'billing' && n.id !== 'settings').map((n, i) => {
          const count = counts[n.id];
          return (
            <div key={n.id}>
              {i === 1 && <div className="nav-section caps">Operations</div>}
              {i === 4 && <div className="nav-section caps">Business</div>}
              <a
                href={`#/${n.id}`}
                className={cx('nav-item', route.page === n.id && 'is-active', collapsed && 'tip tip-right')}
                data-tip={collapsed ? n.label : undefined}
                aria-current={route.page === n.id ? 'page' : undefined}
                onClick={onNavigate}
              >
                <n.icon />
                <span className="nav-label truncate">{n.label}</span>
                {count > 0 && <span className={cx('nav-count', n.id === 'expiry' && alerts.expired.length && 'danger')}>{count}</span>}
              </a>
            </div>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="demo-ribbon" title="Data is stored in this browser only. Payments are recorded, not processed.">
          <FlaskConical />
          <span>Demo data · saved in this browser only</span>
        </div>
        <a href="#/settings" className={cx('nav-item', route.page === 'settings' && 'is-active', collapsed && 'tip tip-right')} data-tip={collapsed ? 'Settings' : undefined} onClick={onNavigate}>
          {(() => { const S = NAV.find((n) => n.id === 'settings').icon; return <S />; })()}
          <span className="nav-label">Settings</span>
        </a>
        <button className="nav-item desktop-only" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
          <span className="nav-label">Collapse</span>
          <Kbd>[</Kbd>
        </button>
      </div>
    </aside>
  );
}

function Notifications({ alerts, go, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => !ref.current?.contains(e.target) && !e.target.closest('[data-notif-toggle]') && onClose();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);
  const items = [
    ...alerts.expired.slice(0, 4).map((e) => ({ key: `x${e.batch.id}`, tone: 'danger', icon: PackageX, title: `${e.med.name} batch ${e.batch.batchNo} has expired`, desc: `${e.batch.qty} ${e.med.unit}s blocked from sale · remove from shelf`, to: 'expiry' })),
    ...alerts.out.slice(0, 3).map((e) => ({ key: `o${e.med.id}`, tone: 'danger', icon: AlertTriangle, title: `${e.med.name} is out of stock`, desc: 'No sellable batches left', to: `inventory/${e.med.id}` })),
    ...alerts.low.slice(0, 4).map((e) => ({ key: `l${e.med.id}`, tone: 'warning', icon: AlertTriangle, title: `${e.med.name} is running low`, desc: `${e.qty} left · reorder level ${e.med.minStock}`, to: `inventory/${e.med.id}` })),
    ...alerts.expiring.slice(0, 4).map((e) => ({ key: `s${e.batch.id}`, tone: 'warning', icon: CalendarClock, title: `${e.med.name} expires in ${e.days} days`, desc: `Batch ${e.batch.batchNo} · ${e.batch.qty} left · ${fmtExpiry(e.batch.expDate)}`, to: 'expiry' })),
  ];
  return (
    <div ref={ref} className="popover notif-panel" role="dialog" aria-label="Notifications">
      <div className="notif-head">
        <h3>Alerts</h3>
        <span className="badge">{items.length} active</span>
      </div>
      <div className="notif-list">
        {items.length === 0 && (
          <div className="empty empty-sm">
            <div className="empty-art"><Bell /></div>
            <h3>All clear</h3>
            <p>No stock or expiry alerts right now.</p>
          </div>
        )}
        {items.map((it) => (
          <button key={it.key} className="notif-item" onClick={() => { go(it.to); onClose(); }}>
            <span className={cx('notif-icon', it.tone)}><it.icon /></span>
            <span className="grow">
              <span className="strong" style={{ display: 'block', fontWeight: 'var(--weight-medium)' }}>{it.title}</span>
              <span className="subtle" style={{ fontSize: 'var(--text-xs)' }}>{it.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ProfileMenu({ theme, onClose, go }) {
  const { state } = useStore();
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => !ref.current?.contains(e.target) && !e.target.closest('[data-profile-toggle]') && onClose();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);
  return (
    <div ref={ref} className="popover" style={{ right: 0, top: 40, width: 248 }} role="menu">
      <div style={{ padding: '10px 10px 8px' }}>
        <div className="strong">{state.settings.pharmacistName}</div>
        <div className="subtle" style={{ fontSize: 'var(--text-xs)' }}>Pharmacist · Reg. {state.settings.pharmacistReg}</div>
      </div>
      <div className="menu-sep" />
      <div className="menu-label caps">Theme</div>
      {[['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Match system', Laptop]].map(([v, l, I]) => (
        <button key={v} className={cx('menu-item', theme.mode === v && 'is-active')} onClick={() => theme.setMode(v)} role="menuitemradio" aria-checked={theme.mode === v}>
          <I /> {l}
          {theme.mode === v && <span style={{ marginLeft: 'auto', color: 'var(--brand)' }}>●</span>}
        </button>
      ))}
      <div className="menu-sep" />
      <button className="menu-item" onClick={() => { go('settings'); onClose(); }}><User /> Store & profile settings</button>
      <button className="menu-item" disabled title="Sign-in isn't set up in this demo"><LogOut /> Sign out <span className="subtle" style={{ marginLeft: 'auto', fontSize: 'var(--text-2xs)' }}>Demo</span></button>
    </div>
  );
}

function CommandPalette({ onClose, go }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const listRef = useRef(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const actions = [
      { group: 'Actions', id: 'a-bill', icon: Plus, label: 'Start a new bill', meta: 'F2', to: 'billing' },
      { group: 'Actions', id: 'a-med', icon: Plus, label: 'Add a medicine', to: 'inventory?new=1' },
      { group: 'Actions', id: 'a-pat', icon: UserPlus, label: 'Register a patient', to: 'patients?new=1' },
      { group: 'Actions', id: 'a-stock', icon: Plus, label: 'Receive stock', to: 'inventory?receive=1' },
    ];
    const pages = NAV.map((n) => ({ group: 'Go to', id: `p-${n.id}`, icon: n.icon, label: n.label, to: n.id }));
    if (!s) return [...actions, ...pages];
    const meds = searchMedicines(state.medicines, s).slice(0, 6).map((m) => ({ group: 'Medicines', id: m.id, icon: Search, label: `${m.name}`, meta: `${m.brand} · ${sellableQty(m)} in stock`, to: `inventory/${m.id}` }));
    const digits = s.replace(/\D/g, '');
    const pats = state.patients
      .filter((p) => p.name.toLowerCase().includes(s) || (digits.length >= 3 && p.mobile.includes(digits)))
      .slice(0, 5)
      .map((p) => ({ group: 'Patients', id: p.id, icon: User, label: p.name, meta: fmtMobile(p.mobile), to: `patients/${p.id}` }));
    const bills = state.bills
      .filter((b) => b.invoiceNo.toLowerCase().includes(s))
      .slice(0, 4)
      .map((b) => ({ group: 'Bills', id: b.id, icon: Search, label: b.invoiceNo, meta: `${b.patientName} · ${inr(b.totals.total)}`, to: `patients/${b.patientId || ''}?bill=${b.id}`, bill: b }));
    const filt = [...actions, ...pages].filter((a) => a.label.toLowerCase().includes(s));
    return [...meds, ...pats, ...bills, ...filt];
  }, [q, state]);

  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const run = (r) => {
    if (!r) return;
    if (r.bill && !r.bill.patientId) go(`reports?bill=${r.bill.id}`);
    else go(r.to);
    onClose();
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(results[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let lastGroup = null;
  return (
    <div className="overlay" style={{ paddingTop: '12vh' }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Search">
        <div className="palette-input">
          <Search />
          <input autoFocus placeholder="Search medicines, patients, invoices, or jump to…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} aria-label="Search everything" />
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="palette-list" ref={listRef}>
          {results.length === 0 && (
            <div className="empty empty-sm">
              <div className="empty-art"><Search /></div>
              <h3>No matches for "{q}"</h3>
              <p>Try a brand, generic name, mobile number or invoice number.</p>
            </div>
          )}
          {results.map((r, i) => {
            const header = r.group !== lastGroup ? <div className="palette-group caps">{r.group}</div> : null;
            lastGroup = r.group;
            return (
              <div key={`${r.group}-${r.id}`}>
                {header}
                <button className={cx('palette-item', i === idx && 'is-active')} onMouseMove={() => setIdx(i)} onClick={() => run(r)}>
                  <r.icon />
                  <span className="truncate">{r.label}</span>
                  {r.meta && <span className="meta">{r.meta}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="palette-foot">
          <span><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
          <span><Kbd><CornerDownLeft size={10} /></Kbd> to open</span>
          <span><Kbd>Esc</Kbd> to close</span>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ route, go, theme, children }) {
  const alerts = useAlerts();
  const [collapsed, setCollapsed] = useState(() => readStore('medora:sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [notif, setNotif] = useState(false);
  const [profile, setProfile] = useState(false);
  const { state } = useStore();

  useEffect(() => { writeStore('medora:sidebar', collapsed ? 'collapsed' : 'open'); }, [collapsed]);
  useEffect(() => setMobileOpen(false), [route.page]);

  useHotkeys({
    'mod+k': () => setPalette((p) => !p),
    '/': () => setPalette(true),
    f2: () => go('billing'),
    'alt+n': () => go('billing'),
    '[': () => setCollapsed((c) => !c),
    'alt+d': () => go('dashboard'),
    'alt+i': () => go('inventory'),
    'alt+p': () => go('patients'),
    'alt+e': () => go('expiry'),
    'alt+r': () => go('reports'),
  }, [go]);
  // '/' and '[' should only fire when not typing; useHotkeys already ignores
  // plain keys inside inputs.

  const title = pageTitle(route.page);
  const sub = route.id && route.page === 'inventory' ? state.medicines.find((m) => m.id === route.id)?.name : route.id && route.page === 'patients' ? state.patients.find((p) => p.id === route.id)?.name : null;

  return (
    <div className={cx('app', collapsed && 'is-collapsed', mobileOpen && 'mobile-open')}>
      <Sidebar route={route} go={go} collapsed={collapsed} setCollapsed={setCollapsed} alerts={alerts} onNavigate={() => setMobileOpen(false)} />
      {mobileOpen && <div className="drawer-overlay" style={{ zIndex: 25 }} onClick={() => setMobileOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn mobile-only" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu /></button>
          <div className="topbar-title truncate">
            {sub ? (
              <>
                <a href={`#/${route.page}`} className="crumb">{title}</a>
                <span className="crumb-sep">/</span>
                <span className="truncate">{sub}</span>
              </>
            ) : (
              <span>{title}</span>
            )}
          </div>
          <button className="global-search" onClick={() => setPalette(true)} aria-label="Search">
            <Search />
            <span className="label">Search medicines, patients, bills…</span>
            <Kbd>{modKey} K</Kbd>
          </button>
          <div className="topbar-actions">
            <button className="icon-btn tip" data-tip={theme.resolved === 'dark' ? 'Light theme' : 'Dark theme'} onClick={theme.toggle} aria-label="Toggle theme">
              {theme.resolved === 'dark' ? <Sun /> : <Moon />}
            </button>
            <button className="icon-btn" data-notif-toggle onClick={() => setNotif((n) => !n)} aria-label={`Alerts, ${alerts.count} active`} aria-expanded={notif}>
              <Bell />
              {alerts.count > 0 && <span className="dot" />}
            </button>
            {notif && <Notifications alerts={alerts} go={go} onClose={() => setNotif(false)} />}
            <span className="topbar-sep" />
            <button className="profile-btn" data-profile-toggle onClick={() => setProfile((p) => !p)} aria-label="Profile and theme" aria-expanded={profile}>
              <span className="avatar avatar-sm">{initials(state.settings.pharmacistName)}</span>
            </button>
            {profile && <ProfileMenu theme={theme} go={go} onClose={() => setProfile(false)} />}
          </div>
        </header>
        <main className="content" id="main">{children}</main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} go={go} />}
    </div>
  );
}

