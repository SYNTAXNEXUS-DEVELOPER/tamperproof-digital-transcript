import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type ToastTone = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ToastOptions {
  title?: string;
  description?: string;
  tone?: ToastTone;
  /** Duration in ms before auto-dismiss. Pass `0` for persistent (e.g. loading). */
  duration?: number;
}

export interface ToastRecord extends Required<Pick<ToastOptions, 'tone' | 'duration'>> {
  id: string;
  title?: string;
  description: string;
  createdAt: number;
}

interface ToastContextValue {
  toast: (message: string, options?: ToastOptions) => string;
  success: (message: string, title?: string) => string;
  error: (message: string, title?: string) => string;
  warning: (message: string, title?: string) => string;
  info: (message: string, title?: string) => string;
  loading: (message: string, title?: string) => string;
  updateToast: (id: string, message: string, options?: ToastOptions) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const DEFAULT_DURATIONS: Record<ToastTone, number> = {
  success: 4500,
  info: 4500,
  warning: 6000,
  error: 6500,
  loading: 0,
};

const TONE_ICONS: Record<ToastTone, React.ReactNode> = {
  success: <CheckCircle2 size={18} strokeWidth={2.2} />,
  error: <AlertCircle size={18} strokeWidth={2.2} />,
  warning: <AlertTriangle size={18} strokeWidth={2.2} />,
  info: <Info size={18} strokeWidth={2.2} />,
  loading: <Loader2 size={18} strokeWidth={2.2} className="mx-spinner" />,
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const handle = timersRef.current.get(id);
    if (handle !== undefined) {
      window.clearTimeout(handle);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      clearTimer(id);
      if (durationMs > 0) {
        const handle = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, handle);
      }
    },
    [clearTimer, dismissToast]
  );

  const toast = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const id = `vt-toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tone = options.tone ?? 'info';
      const durationMs = options.duration ?? DEFAULT_DURATIONS[tone];

      const record: ToastRecord = {
        id,
        title: options.title,
        description: options.description || message,
        tone,
        duration: durationMs,
        createdAt: Date.now(),
      };

      setToasts((prev) => [record, ...prev].slice(0, 5));
      scheduleDismiss(id, durationMs);
      return id;
    },
    [scheduleDismiss]
  );

  const updateToast = useCallback(
    (id: string, message: string, options: ToastOptions = {}) => {
      const tone = options.tone ?? 'info';
      const durationMs = options.duration ?? DEFAULT_DURATIONS[tone];
      setToasts((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                title: options.title ?? t.title,
                description: options.description || message,
                tone,
                duration: durationMs,
              }
            : t
        )
      );
      scheduleDismiss(id, durationMs);
    },
    [scheduleDismiss]
  );

  const success = useCallback(
    (message: string, title?: string) => toast(message, { tone: 'success', title }),
    [toast]
  );
  const error = useCallback(
    (message: string, title?: string) => toast(message, { tone: 'error', title }),
    [toast]
  );
  const warning = useCallback(
    (message: string, title?: string) => toast(message, { tone: 'warning', title }),
    [toast]
  );
  const info = useCallback(
    (message: string, title?: string) => toast(message, { tone: 'info', title }),
    [toast]
  );
  const loading = useCallback(
    (message: string, title?: string) => toast(message, { tone: 'loading', title, duration: 0 }),
    [toast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      success,
      error,
      warning,
      info,
      loading,
      updateToast,
      dismissToast,
    }),
    [toast, success, error, warning, info, loading, updateToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className="lq-toast-viewport"
            aria-live="polite"
            aria-relevant="additions removals"
            role="region"
            aria-label="Notifications"
          >
            <AnimatePresence initial={false} mode="popLayout">
              {toasts.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  role={item.tone === 'error' ? 'alert' : 'status'}
                  aria-live={item.tone === 'error' ? 'assertive' : 'polite'}
                  className={`lq-toast lq-toast-${item.tone}`}
                  initial={{ opacity: 0, y: -22, scale: 0.88, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -14, scale: 0.9, filter: 'blur(6px)' }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 30,
                    mass: 0.85,
                  }}
                >
                  <div className="lq-toast-icon" aria-hidden="true">
                    {TONE_ICONS[item.tone]}
                  </div>
                  <div className="lq-toast-content">
                    {item.title && <div className="lq-toast-title">{item.title}</div>}
                    <div className="lq-toast-desc">{item.description}</div>
                  </div>
                  <button
                    type="button"
                    className="lq-toast-close"
                    onClick={() => dismissToast(item.id)}
                    aria-label="Dismiss notification"
                  >
                    <X size={14} />
                  </button>
                  {item.duration > 0 && (
                    <motion.span
                      className="lq-toast-progress"
                      initial={{ scaleX: 1 }}
                      animate={{ scaleX: 0 }}
                      transition={{ duration: item.duration / 1000, ease: 'linear' }}
                      aria-hidden="true"
                    />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
