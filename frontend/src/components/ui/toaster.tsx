"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { type ToastMessage, useUiStore } from "@/store/ui-store";
import { cn } from "@/lib/utils";

const AUTO_DISMISS_MS = 3800;

function ToastBannerItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}) {
  const router = useRouter();
  const itemRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef(false);

  const animateExit = useCallback(
    (onDone?: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      const el = itemRef.current;
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!el || reducedMotion) {
        onDismiss(toast.id);
        onDone?.();
        return;
      }
      gsap.killTweensOf(el);
      gsap.to(el, {
        y: -96,
        opacity: 0,
        duration: 0.3,
        ease: "power2.in",
        onComplete: () => {
          onDismiss(toast.id);
          onDone?.();
        },
      });
    },
    [onDismiss, toast.id]
  );

  useEffect(() => {
    const el = itemRef.current;
    if (!el) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!reducedMotion) {
      gsap.fromTo(
        el,
        { y: -96, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.42, ease: "power3.out" }
      );
    }

    const timer = window.setTimeout(() => {
      animateExit();
    }, AUTO_DISMISS_MS);

    return () => {
      window.clearTimeout(timer);
      gsap.killTweensOf(el);
    };
  }, [animateExit]);

  return (
    <div
      ref={itemRef}
      role={toast.href ? "button" : "status"}
      tabIndex={toast.href ? 0 : undefined}
      onClick={() => {
        if (toast.href) {
          const href = toast.href;
          animateExit(() => {
            router.push(href);
          });
        }
      }}
      onKeyDown={(e) => {
        if (toast.href && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          const href = toast.href;
          animateExit(() => {
            router.push(href);
          });
        }
      }}
      className={cn(
        "pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl",
        toast.href && "cursor-pointer hover:brightness-[0.98] dark:hover:brightness-110",
        toast.variant === "warning"
          ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/95 dark:bg-rose-950/95 text-rose-950 dark:text-rose-100"
          : "border-[var(--border)] bg-[var(--surface)]/95 text-[var(--foreground)]"
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {toast.actorName && (
          <Avatar
            src={toast.avatarUrl}
            name={toast.actorName}
            className="h-9 w-9 shrink-0 text-xs ring-1 ring-[var(--border)]"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{toast.title}</p>
          {toast.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-[var(--muted-foreground)]">
              {toast.description}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          animateExit();
        }}
        aria-label="Dismiss notification"
        className="shrink-0 rounded-full p-1.5 text-[var(--muted-foreground)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useUiStore((state) => state.toasts);
  const dismissToast = useUiStore((state) => state.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col gap-2 px-3 pt-3 sm:px-6 sm:pt-4">
      {toasts.map((toast) => (
        <ToastBannerItem key={toast.id} toast={toast} onDismiss={dismissToast} />
      ))}
    </div>
  );
}
