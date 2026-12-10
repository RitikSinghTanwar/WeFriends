"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { cn } from "@/lib/utils";

export function DoodleLoader({
  fullScreen = false,
  label = "Loading Doodle...",
  className,
}: {
  fullScreen?: boolean;
  label?: string;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ repeat: -1 });
      tl.to("[data-loader-icon]", {
        y: -18,
        scaleX: 0.94,
        scaleY: 1.08,
        duration: 0.34,
        ease: "power2.out",
      })
        .to(
          "[data-loader-shadow]",
          {
            scaleX: 0.65,
            opacity: 0.35,
            duration: 0.34,
            ease: "power2.out",
          },
          "<"
        )
        .to("[data-loader-icon]", {
          y: 0,
          scaleX: 1.08,
          scaleY: 0.9,
          duration: 0.28,
          ease: "power2.in",
        })
        .to(
          "[data-loader-shadow]",
          {
            scaleX: 1.08,
            opacity: 0.75,
            duration: 0.28,
            ease: "power2.in",
          },
          "<"
        )
        .to("[data-loader-icon]", {
          scaleX: 1,
          scaleY: 1,
          duration: 0.22,
          ease: "elastic.out(1, 0.45)",
        })
        .to(
          "[data-loader-shadow]",
          {
            scaleX: 0.9,
            opacity: 0.55,
            duration: 0.22,
            ease: "power1.out",
          },
          "<"
        );
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn(
        "flex flex-col items-center justify-center gap-3 bg-[var(--background)] text-[var(--foreground)]",
        fullScreen ? "min-h-[100dvh] w-full" : "h-full w-full py-12",
        className
      )}
    >
      <div className="relative flex flex-col items-center">
        <div
          data-loader-icon
          className="flex h-16 w-16 items-center justify-center rounded-[22px] border border-[var(--border)] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xl"
        >
          <span
            style={{
              fontFamily: 'var(--font-brand), "DynaPuff", cursive, sans-serif',
            }}
            className="text-3xl font-bold leading-none select-none"
          >
            D
          </span>
        </div>
        <div
          data-loader-shadow
          className="mt-2.5 h-2 w-10 rounded-full bg-[var(--foreground)]/20 blur-[2px]"
        />
      </div>
      <span
        style={{
          fontFamily: 'var(--font-brand), "DynaPuff", cursive, sans-serif',
        }}
        className="text-sm font-semibold tracking-tight text-[var(--muted-foreground)]"
      >
        Doodle
      </span>
    </div>
  );
}
