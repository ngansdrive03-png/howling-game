import { useEffect, useId, useRef } from 'react';
import { Button } from './Button';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmTone?: 'primary' | 'danger';
  className?: string;
}

/**
 * Accessible dark confirmation modal dialog (ESC & backdrop close, initial focus
 * on cancel button, Tab trap, and focus restoration) used for Host `Leave` in Lobby.
 */
export function ConfirmModal({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  confirmTone = 'danger',
  className = '',
}: ConfirmModalProps) {
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancelRef.current();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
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

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-[24px] bg-black/75 backdrop-blur-[2px]"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className={`w-full max-w-[340px] bg-[var(--color-surface-primary)] border border-[var(--color-border-primary)] rounded-[var(--radius-16)] p-[24px] shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col gap-[20px] ${className}`}
      >
        <div className="flex flex-col gap-[8px]">
          <h2
            id={titleId}
            className="font-serif-display text-[28px] leading-[34px] font-medium text-[var(--color-contents-primary)]"
          >
            {title}
          </h2>
          <p
            id={bodyId}
            className="text-[14px] leading-[21px] font-normal text-[var(--color-contents-secondary)]"
          >
            {body}
          </p>
        </div>

        <div className="flex flex-col gap-[10px] w-full">
          {confirmTone === 'danger' ? (
            <button
              type="button"
              onClick={onConfirm}
              className="w-full min-h-[52px] px-[16px] py-[14px] rounded-[var(--radius-12)] bg-[#2d1720] border border-[var(--color-status-error)]/65 text-[#ff9c90] font-semibold text-[16px] leading-[24px] cursor-pointer hover:border-[var(--color-status-error)] active:scale-[0.99] transition-all select-none"
            >
              {confirmLabel}
            </button>
          ) : (
            <Button variant="primary" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          )}

          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="w-full min-h-[52px] px-[16px] py-[14px] rounded-[var(--radius-12)] bg-[var(--color-button-secondary-bg)] border border-[var(--color-button-secondary-border)] text-[var(--color-button-secondary-label)] font-semibold text-[16px] leading-[24px] cursor-pointer hover:border-[var(--color-border-select)]/60 active:scale-[0.99] transition-all select-none"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
