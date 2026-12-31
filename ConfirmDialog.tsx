import React, { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Bevestigen',
  cancelLabel = 'Annuleren',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Enter') onConfirm();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel, onConfirm]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          <div className={`modal-icon ${danger ? 'modal-icon-danger' : 'modal-icon-info'}`}>
            <AlertTriangle size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 id="confirm-dialog-title" style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>
              {title}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 4, lineHeight: 1.5 }}>
              {message}
            </p>
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18, gap: 8 }}>
          <button id="btn-modal-cancel" type="button" className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            id="btn-modal-confirm"
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
