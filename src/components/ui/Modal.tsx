import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  maxWidthClass?: string;
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  onSubmit,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const contentBody = (
    <div
      ref={bodyRef}
      className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 tablet:p-6"
    >
      {children}
    </div>
  );

  const contentFooter = footer ? (
    <div className="shrink-0 px-5 py-3.5 tablet:px-6 tablet:py-4 border-t border-[#D5E4B6] bg-white flex flex-wrap items-center justify-end gap-2.5">
      {footer}
    </div>
  ) : null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-3 tablet:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`animate-modal-enter w-full ${maxWidthClass} bg-white rounded-[24px] tablet:rounded-[28px] border border-[#D5E4B6] shadow-[0_24px_60px_rgba(16,18,16,0.28)] overflow-hidden max-h-[90dvh] flex flex-col`}
      >
        {/* Sticky Top Header */}
        <div className="shrink-0 flex items-start justify-between gap-4 px-5 py-4 tablet:px-6 tablet:py-5 border-b border-[#D5E4B6] bg-white">
          <div className="min-w-0">
            <h2 className="font-display text-base tablet:text-lg font-bold text-[#20251D] leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#6F7B68] mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#6F7B68] hover:text-[#20251D] hover:bg-[#F0F8DF] transition-colors cursor-pointer shrink-0"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body + Sticky Bottom Footer */}
        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
            {contentBody}
            {contentFooter}
          </form>
        ) : (
          <>
            {contentBody}
            {contentFooter}
          </>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, loading, onCancel]);

  if (!open) return null;

  const dialogNode = (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="animate-modal-enter w-full max-w-md bg-white rounded-[24px] tablet:rounded-[28px] border border-[#D5E4B6] shadow-[0_24px_60px_rgba(16,18,16,0.28)] overflow-hidden max-h-[90dvh] flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto p-5 tablet:p-6">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                danger ? 'bg-[#D13447]/10 text-[#D13447]' : 'bg-[#DCECB8] text-[#20251D]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#20251D]">{title}</h3>
              <p className="text-sm text-[#4E5849] mt-1.5 leading-relaxed">{description}</p>
            </div>
          </div>
        </div>
        <div className="shrink-0 px-5 py-3.5 tablet:px-6 tablet:py-4 border-t border-[#D5E4B6] bg-white flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="font-display px-5 py-2.5 text-sm font-semibold text-[#4E5849] bg-white border border-[#D5E4B6] rounded-full hover:text-[#20251D] hover:bg-[#F0F8DF] transition-colors whitespace-nowrap cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`font-display px-5 py-2.5 text-sm font-semibold rounded-full transition-all active:scale-[0.98] whitespace-nowrap disabled:opacity-60 cursor-pointer ${
              danger
                ? 'bg-[#D13447] hover:bg-[#b82a3b] text-white'
                : 'bg-[#B5D45D] hover:bg-[#C5E370] text-[#171A17]'
            }`}
          >
            {loading ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(dialogNode, document.body) : dialogNode;
}
