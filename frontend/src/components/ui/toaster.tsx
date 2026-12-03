"use client";

import { Info, X } from "lucide-react";
import { useUiStore } from "@/store/ui-store";

export function Toaster() {
  const toasts = useUiStore((state) => state.toasts);
  const dismissToast = useUiStore((state) => state.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-4 shadow-lg backdrop-blur"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
          <div className="flex-1 text-sm">
            <p className="font-semibold text-[var(--foreground)]">
              {toast.title}
            </p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded-full p-1 text-slate-400 hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

