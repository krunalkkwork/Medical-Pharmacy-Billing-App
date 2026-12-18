import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from '../../utils/format';

function useEscape(onClose, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const h = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [onClose, active]);
}

function useFocusTrap(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const prev = document.activeElement;
    const first = el.querySelector('[data-autofocus]') || el.querySelector('input:not([disabled]), select, textarea, button:not([disabled])');
    // Don't steal focus if the user already clicked into the dialog.
    const t = setTimeout(() => { if (!el.contains(document.activeElement)) first?.focus(); }, 30);
    const h = (e) => {
      if (e.key !== 'Tab') return;
      const nodes = [...el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (!nodes.length) return;
      const a = nodes[0];
      const z = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    el.addEventListener('keydown', h);
    return () => {
      clearTimeout(t);
      el.removeEventListener('keydown', h);
      prev?.focus?.();
    };
  }, [ref]);
}

export function Modal({ title, description, children, footer, onClose, size, icon }) {
  const ref = useRef(null);
  useEscape(onClose);
  useFocusTrap(ref);
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} className={cx('modal', size && `modal-${size}`)} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="modal-header">
          <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
            {icon}
            <div>
              <h2>{title}</h2>
              {description && <p>{description}</p>}
            </div>
          </div>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Drawer({ header, children, footer, onClose, width }) {
  const ref = useRef(null);
  useEscape(onClose);
  useFocusTrap(ref);
  return createPortal(
    <>
      <div className="drawer-overlay" onMouseDown={onClose} />
      <aside ref={ref} className="drawer" role="dialog" aria-modal="true" style={width ? { width: `min(${width}px, 100vw)` } : undefined}>
        <div className="drawer-header">
          <div className="grow">{header}</div>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-footer">{footer}</div>}
      </aside>
    </>,
    document.body
  );
}

export function ConfirmDialog({ title, description, confirmLabel = 'Confirm', danger, onConfirm, onClose, children }) {
  return (
    <Modal
      size="sm"
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className={cx('btn', danger ? 'btn-danger' : 'btn-primary')} onClick={onConfirm} data-autofocus>
            {confirmLabel}
          </button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
