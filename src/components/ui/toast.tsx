"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  notify: (toast: {
    title: string;
    message?: string;
    variant?: ToastVariant;
  }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, { border: string; dot: string }> = {
  success: { border: "rgba(16,185,129,0.45)", dot: "#34d399" },
  error: { border: "rgba(220,38,38,0.5)", dot: "#f87171" },
  warning: { border: "rgba(234,179,8,0.45)", dot: "#eab308" },
  info: { border: "rgba(212,175,55,0.4)", dot: "#d4af37" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback<ToastContextValue["notify"]>((toast) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, ...toast, variant: toast.variant ?? "info" }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-[min(92vw,380px)]"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const styles = VARIANT_STYLES[toast.variant];
  return (
    <div
      role="status"
      className="toast-enter glass-card p-4 flex items-start gap-3 cursor-pointer"
      style={{ borderColor: styles.border }}
      onClick={() => onDismiss(toast.id)}
    >
      <span
        className="mt-1.5 h-2 w-2 shrink-0 rounded-full pulse-dot"
        style={{ background: styles.dot }}
        aria-hidden
      />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{toast.title}</p>
        {toast.message && (
          <p className="muted-text text-xs mt-0.5 break-words">{toast.message}</p>
        )}
      </div>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within <ToastProvider>");
  }
  return ctx;
}