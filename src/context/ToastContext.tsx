import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  durationMs: number;
  remainingMs: number;
  startedAt: number;
  paused: boolean;
}

interface ToastContextValue {
  toast: {
    success: (message: string) => void;
    info: (message: string) => void;
    warning: (message: string) => void;
    error: (message: string) => void;
  };
}

const MAX_VISIBLE = 3;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: string) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, delay: number) => {
      if (timersRef.current[id]) {
        clearTimeout(timersRef.current[id]);
      }
      timersRef.current[id] = setTimeout(() => {
        dismiss(id);
      }, Math.max(100, delay));
    },
    [dismiss]
  );

  const pushToast = useCallback(
    (variant: ToastVariant, message: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const durationMs = variant === 'warning' || variant === 'error' ? 4000 : 2000;
      const now = Date.now();
      const newItem: ToastItem = {
        id,
        variant,
        message,
        durationMs,
        remainingMs: durationMs,
        startedAt: now,
        paused: false,
      };

      setItems((prev) => {
        const next = [...prev, newItem];
        if (next.length > MAX_VISIBLE) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE);
          for (const e of evicted) {
            if (timersRef.current[e.id]) {
              clearTimeout(timersRef.current[e.id]);
              delete timersRef.current[e.id];
            }
          }
          return next.slice(-MAX_VISIBLE);
        }
        return next;
      });

      scheduleDismiss(id, durationMs);
    },
    [scheduleDismiss]
  );

  const pauseToast = useCallback((id: string) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id || item.paused) return item;
        const elapsed = Date.now() - item.startedAt;
        return {
          ...item,
          paused: true,
          remainingMs: Math.max(200, item.remainingMs - elapsed),
        };
      })
    );
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id || !item.paused) return item;
          scheduleDismiss(id, item.remainingMs);
          return {
            ...item,
            paused: false,
            startedAt: Date.now(),
          };
        })
      );
    },
    [scheduleDismiss]
  );

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const value: ToastContextValue = {
    toast: {
      success: (msg) => pushToast('success', msg),
      info: (msg) => pushToast('info', msg),
      warning: (msg) => pushToast('warning', msg),
      error: (msg) => pushToast('error', msg),
    },
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-4 right-4 z-[90] flex w-full max-w-[360px] flex-col gap-2"
      >
        {items.map((item) => {
          const styleMap: Record<ToastVariant, string> = {
            success: 'border-emerald-200 bg-white text-[#101828]',
            info: 'border-[#c7d2fe] bg-white text-[#101828]',
            warning: 'border-amber-200 bg-white text-[#101828]',
            error: 'border-red-200 bg-white text-[#101828]',
          };
          const iconMap: Record<ToastVariant, React.ReactNode> = {
            success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />,
            info: <Info className="h-4 w-4 shrink-0 text-[#465fff]" />,
            warning: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />,
            error: <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />,
          };
          return (
            <div
              key={item.id}
              onMouseEnter={() => pauseToast(item.id)}
              onMouseLeave={() => resumeToast(item.id)}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-sm transition-all ${styleMap[item.variant]}`}
            >
              <div className="mt-0.5">{iconMap[item.variant]}</div>
              <div className="flex-1 text-[13px] leading-5 text-[#1d2939]">{item.message}</div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="关闭提示"
                className="rounded p-0.5 text-[#98a2b3] hover:bg-slate-100 hover:text-[#475467]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx.toast;
}
