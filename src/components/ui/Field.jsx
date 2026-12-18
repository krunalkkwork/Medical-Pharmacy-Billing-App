import { Children, cloneElement, isValidElement, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { cx } from '../../utils/format';

const CONTROLS = new Set(['input', 'select', 'textarea']);

/** Links the label to its control so screen readers and clicks work, and
 *  points the control at its hint or error text. */
export function Field({ label, required, hint, error, children, className, htmlFor }) {
  const auto = useId();
  let id = htmlFor;
  const msgId = `${auto}-msg`;
  const only = Children.count(children) === 1 && isValidElement(children) ? children : null;
  if (only && CONTROLS.has(only.type)) {
    id = only.props.id || htmlFor || auto;
    children = cloneElement(only, {
      id,
      'aria-invalid': error ? true : only.props['aria-invalid'],
      'aria-describedby': error || hint ? msgId : only.props['aria-describedby'],
    });
  } else if (only && !id) {
    // A wrapped control (e.g. an input inside .input-wrap): link the first one.
    let linked = false;
    const kids = Children.map(only.props.children, (c) => {
      if (linked || !isValidElement(c) || !CONTROLS.has(c.type)) return c;
      linked = true;
      id = c.props.id || auto;
      return cloneElement(c, { id, 'aria-invalid': error ? true : c.props['aria-invalid'], 'aria-describedby': error || hint ? msgId : c.props['aria-describedby'] });
    });
    if (linked) children = cloneElement(only, {}, kids);
  }
  return (
    <div className={cx('field', className)}>
      {label && (
        <label className="field-label" htmlFor={id}>
          {label}
          {required && <span className="req" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <div className="field-error" role="alert" id={msgId}>
          <AlertCircle /> {error}
        </div>
      ) : hint ? (
        <div className="field-hint" id={msgId}>{hint}</div>
      ) : null}
    </div>
  );
}

export function Kbd({ children }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function EmptyState({ icon: Icon, title, children, action, small }) {
  return (
    <div className={cx('empty', small && 'empty-sm')}>
      {Icon && (
        <div className="empty-art">
          <Icon strokeWidth={1.75} />
        </div>
      )}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.icon && <o.icon size={13} />}
          {o.label}
          {o.count != null && <span className="count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
