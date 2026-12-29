import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

const PHONE = window.matchMedia('(max-width: 600px)'); // same as in index.css

export function Button({ variant = 'secondary', icon: Icon, children, className = '', ...props }) {
  const Tag = props.href ? 'a' : 'button';
  return (
    <Tag {...(props.href ? {} : { type: 'button' })} {...props} className={`btn btn-${variant} ${className}`}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </Tag>
  );
}

export function Field({ label, hint, error, warning, as = 'input', className = '', children, ...props }) {
  const Tag = as;
  const id = useId();
  const note = error || warning || hint;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <Tag id={id} aria-invalid={error ? true : undefined} aria-describedby={note ? `${id}-note` : undefined} {...props}>
        {children}
      </Tag>
      {note && <p id={`${id}-note`} className={`note ${error ? 'note-error' : warning ? 'note-warning' : ''}`}>{note}</p>}
    </div>
  );
}

export function PageHeader({ title, description, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Stats({ items }) {
  return (
    <dl className="stats card">
      {items.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

// Shows a long list in parts, because drawing thousands of rows at once freezes a phone.
const PART = 50;
export function LongList({ items, children }) {
  const [count, setCount] = useState(PART);
  const left = items.length - count;
  return (
    <>
      {children(items.slice(0, count))}
      {left > 0 && <div className="show-more"><Button onClick={() => setCount(count + PART)}>{`Show more (${left} left)`}</Button></div>}
    </>
  );
}

export function Tabs({ label, options, value, onChange }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  );
}

// kind: 'dialog' (centred), 'panel' (right side form) or 'preview' (wide)
export function Modal({ title, kind = 'dialog', onClose, children, footer }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  // On a phone the window comes up from the bottom, and pulling its title down closes it.
  const pull = useRef(null);
  const startPull = e => {
    if (!PHONE.matches || e.target.closest('button')) return;
    pull.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const movePull = e => {
    if (pull.current !== null) ref.current.style.translate = `0 ${Math.max(0, e.clientY - pull.current)}px`;
  };
  const endPull = e => {
    if (pull.current === null) return;
    const far = e.type === 'pointerup' && e.clientY - pull.current > 100;
    pull.current = null;
    ref.current.style.translate = '';
    if (far) onClose();
  };

  return (
    <dialog
      ref={ref}
      className={`modal modal-${kind}`}
      aria-labelledby={titleId}
      onCancel={e => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onMouseDown={e => { if (e.target === ref.current) onClose(); }}
    >
      <div className="modal-box">
        <div className="modal-head" onPointerDown={startPull} onPointerMove={movePull} onPointerUp={endPull} onPointerCancel={endPull}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </dialog>
  );
}

export function Confirm({ title, message, action, danger, onConfirm, onClose }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={() => { onClose(); onConfirm(); }}>{action}</Button>
      </>}
    >
      <p>{message}</p>
    </Modal>
  );
}
