"use client";

import { useRouter } from "next/navigation";
import { ArrowUpRight, Info, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/ui-store";

export function Toaster() {
  const router = useRouter();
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
          role={toast.href ? "button" : undefined}
          tabIndex={toast.href ? 0 : undefined}
          onClick={() => {
            if (!toast.href) return;
            const target = toast.href;
            dismissToast(toast.id);
            router.push(target);
          }}
          onKeyDown={(event) => {
            if (!toast.href) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              const target = toast.href;
              dismissToast(toast.id);
              router.push(target);
            }
          }}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-4 shadow-lg backdrop-blur transition",
            toast.href &&
              "cursor-pointer hover:border-[var(--primary)]/50 hover:shadow-xl"
          )}
        >
          {toast.actorName !== undefined || toast.avatarUrl !== undefined ? (
            <Avatar
              src={toast.avatarUrl}
              name={toast.actorName || toast.title}
              className="mt-0.5 h-9 w-9 shrink-0 text-xs"
            />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
          )}
          <div className="flex-1 text-sm">
            <p className="font-semibold text-[var(--foreground)]">
              {toast.title}
            </p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                {toast.description}
              </p>
            )}
            {toast.href && (
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary)]">
                View <ArrowUpRight className="h-3 w-3" />
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              dismissToast(toast.id);
            }}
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

