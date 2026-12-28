import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  descriptionId?: string;
  children: ReactNode;
  maxWidthClass?: string;
  fullScreenMobile?: boolean;
  variant?: 'modal' | 'drawer';
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Accessible dialog/drawer primitive with:
 * - role="dialog" aria-modal="true"
 * - focus trap (Tab / Shift+Tab stays inside)
 * - Escape closes
 * - restores focus to the trigger control on close
 */
export function Dialog({
  open,
  onClose,
  titleId,
  descriptionId,
  children,
  maxWidthClass = 'max-w-lg',
  fullScreenMobile = false,
  variant = 'modal',
}: DialogProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const container = containerRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !container.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !container.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      const prev = openerRef.current;
      if (prev && typeof prev.focus === 'function' && document.body.contains(prev)) {
        window.setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex ${
            variant === 'drawer'
              ? 'justify-end'
              : `items-center justify-center ${fullScreenMobile ? 'p-0 sm:p-6' : 'p-4'}`
          }`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1B1726]/40 dark:bg-black/55"
            aria-hidden="true"
          />

          <motion.div
            ref={containerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            tabIndex={-1}
            initial={
              variant === 'drawer' ? { x: '100%' } : { opacity: 0, y: 8 }
            }
            animate={variant === 'drawer' ? { x: 0 } : { opacity: 1, y: 0 }}
            exit={variant === 'drawer' ? { x: '100%' } : { opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={
              variant === 'drawer'
                ? `br-overlay-shadow relative z-10 flex h-full h-dvh w-full ${maxWidthClass} flex-col border-l border-[var(--br-border)] bg-[var(--br-page)] focus:outline-none`
                : `br-overlay-shadow relative z-10 flex w-full ${maxWidthClass} flex-col overflow-hidden bg-[var(--br-raised)] focus:outline-none ${
                    fullScreenMobile
                      ? 'h-full h-dvh sm:h-auto sm:max-h-[90dvh] sm:rounded-[10px] sm:border sm:border-[var(--br-border)]'
                      : 'max-h-[90dvh] rounded-[10px] border border-[var(--br-border)]'
                  }`
            }
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
