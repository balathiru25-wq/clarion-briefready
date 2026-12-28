import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ToastState } from '@/frontend/store/projectStore';

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="br-overlay-shadow fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-[10px] border border-[var(--br-border)] bg-[var(--br-raised)] px-4 py-2.5 text-[14px] text-[var(--br-text)]"
        >
          <span className="min-w-0 truncate">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={toast.onAction}
              className="shrink-0 whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[13px] font-semibold text-[var(--br-violet-text)] hover:bg-[var(--br-violet-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="shrink-0 rounded-[8px] p-1 text-[var(--br-muted)] hover:bg-[var(--br-panel)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
