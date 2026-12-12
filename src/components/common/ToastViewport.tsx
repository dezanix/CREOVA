import React from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {AlertCircle, CheckCircle2, Info, X} from 'lucide-react';
import {useAppStore} from '../../store/useAppStore';

export const ToastViewport: React.FC = () => {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  return (
    <div
      className="pointer-events-none fixed bottom-20 right-4 md:bottom-5 md:right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error' || toast.type === 'warning'
                ? AlertCircle
                : Info;

          const iconColor =
            toast.type === 'success'
              ? 'var(--status-success)'
              : toast.type === 'error'
                ? 'var(--status-danger)'
                : toast.type === 'warning'
                  ? 'var(--status-warning)'
                  : 'var(--accent)';

          return (
            <motion.div
              key={toast.id}
              initial={{opacity: 0, y: 12, scale: 0.96}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: 8, scale: 0.96}}
              transition={{duration: 0.18}}
              className="pointer-events-auto neu-surface flex items-start gap-3 rounded-2xl p-3.5"
            >
              <Icon className="h-4 w-4 mt-0.5 shrink-0" style={{color: iconColor}} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
