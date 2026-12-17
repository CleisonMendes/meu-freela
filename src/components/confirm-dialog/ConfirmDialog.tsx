import { useEffect, useId, useRef, useState } from 'react';
import './confirm-dialog.css';

export type ConfirmDialogTone = 'info' | 'warning' | 'danger';

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  details?: string[];
  tone?: ConfirmDialogTone;
  confirmText?: string;
  cancelText?: string;
  requireText?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  details = [],
  tone = 'info',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  requireText,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [typedValue, setTypedValue] = useState('');
  const dialogTitleId = useId();
  const dialogMessageId = useId();
  const dialogInputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTypedValue('');
    previousFocus.current = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      const input = dialogRef.current?.querySelector<HTMLInputElement>('input');
      (input ?? cancelButtonRef.current)?.focus();
    });
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = oldOverflow;
      previousFocus.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onCancel();
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const canConfirm = !requireText || typedValue.trim() === requireText;
  return (
    <div className="mf-confirm-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onCancel();
    }}>
      <div
        ref={dialogRef}
        className={`mf-confirm mf-confirm--${tone}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
        aria-describedby={dialogMessageId}
      >
        <div className="mf-confirm__top">
          <span className={`mf-confirm__icon mf-confirm__icon--${tone}`} aria-hidden="true">
            {tone === 'info' ? 'i' : '!'}
          </span>
          <div className="mf-confirm__intro">
            <p className="mf-confirm__eyebrow">{tone === 'danger' ? 'AÇÃO IRREVERSÍVEL' : tone === 'warning' ? 'ATENÇÃO' : 'CONFIRMAÇÃO'}</p>
            <h2 id={dialogTitleId} className="mf-confirm__title">{title}</h2>
            <p id={dialogMessageId} className="mf-confirm__message">{message}</p>
          </div>
        </div>
        {details.length > 0 && (
          <ul className="mf-confirm__details">
            {details.map((detail, index) => <li key={`${index}-${detail}`}>{detail}</li>)}
          </ul>
        )}
        {requireText && (
          <div className="mf-confirm__typing">
            <label htmlFor={dialogInputId}>Para confirmar, digite <strong>{requireText}</strong>:</label>
            <input
              id={dialogInputId}
              autoComplete="off"
              spellCheck={false}
              value={typedValue}
              disabled={busy}
              onChange={(event) => setTypedValue(event.target.value)}
              placeholder={requireText}
            />
          </div>
        )}
        <div className="mf-confirm__actions">
          <button ref={cancelButtonRef} type="button" className="mf-confirm__btn mf-confirm__btn--cancel" disabled={busy} onClick={onCancel}>{cancelText}</button>
          <button type="button" className={`mf-confirm__btn mf-confirm__btn--${tone}`} disabled={!canConfirm || busy} onClick={onConfirm}>{busy ? 'Processando…' : confirmText}</button>
        </div>
      </div>
    </div>
  );
}
