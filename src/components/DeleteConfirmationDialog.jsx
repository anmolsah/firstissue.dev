import React, { useEffect, useId, useRef } from "react";
import { X, Trash2, AlertTriangle } from "lucide-react";

const DeleteConfirmationDialog = ({
  isOpen,
  onClose,
  onConfirm,
  loading,
  title,
  message,
}) => {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const opener = document.activeElement;
    const cancel = cancelRef.current;
    if (cancel && !cancel.disabled) {
      cancel.focus();
    } else {
      dialogRef.current?.focus();
    }

    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || loading) return;

    const closeOnEscape = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      ref={dialogRef}
      tabIndex={-1}
    >
      <div className="bg-surface rounded-[10px] shadow-2xl w-full max-w-md border border-line">
        <div className="flex items-center justify-between p-5 border-b border-hairline">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-danger" />
            <h2
              id={titleId}
              className="text-xs font-bold font-mono tracking-wider uppercase text-ink"
            >
              {title || "Confirm Delete"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="p-1.5 hover:bg-wash text-subtle hover:text-ink rounded-[10px] transition-colors"
            disabled={loading}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <p id={messageId} className="text-xs text-subtle mb-5 leading-relaxed">
            {message || "This action cannot be undone."}
          </p>

          <div className="flex gap-3">
            <button
              type="button"
              ref={cancelRef}
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-3 py-2 border border-line bg-well text-subtle hover:bg-wash hover:text-ink rounded-[10px] text-xs font-semibold transition-colors disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-danger/15 hover:bg-danger/25 border border-danger/40 text-danger rounded-[10px] text-xs font-semibold transition-colors disabled:opacity-40"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-3.5 w-3.5 border border-danger border-t-transparent" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeleteConfirmationDialog;
