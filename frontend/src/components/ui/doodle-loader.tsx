"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { cn } from "@/lib/utils";

const WORDMARK_LETTERS = ["D", "o", "o", "d", "l", "e"] as const;

export function DoodleLoader({
  fullScreen = false,
  compact = false,
  label = "Loading Doodle...",
  className,
}: {
  fullScreen?: boolean;
  compact?: boolean;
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
        y: compact ? -10 : -16,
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

      gsap.to("[data-loader-letter]", {
        y: compact ? -6 : -9,
        scale: 1.1,
        duration: 0.32,
        ease: "sine.inOut",
        stagger: {
          each: 0.08,
          repeat: -1,
          yoyo: true,
        },
      });
    }, root);

    return () => ctx.revert();
  }, [compact]);

  const showSubtitle = Boolean(label && label !== "Loading Doodle...");

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn(
        "flex flex-col items-center justify-center gap-2.5 bg-[var(--background)] text-[var(--foreground)]",
        fullScreen
          ? "min-h-[100dvh] w-full"
          : compact
            ? "w-full py-6"
            : "h-full w-full py-12",
        className
      )}
    >
      <div className="relative flex flex-col items-center">
        <div
          data-loader-icon
          className={cn(
            "flex items-center justify-center border border-[var(--border)] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xl",
            compact
              ? "h-11 w-11 rounded-2xl"
              : "h-16 w-16 rounded-[22px]"
          )}
        >
          <span
            style={{
              fontFamily: 'var(--font-brand), "DynaPuff", cursive, sans-serif',
            }}
            className={cn(
              "font-bold leading-none select-none",
              compact ? "text-xl" : "text-3xl"
            )}
          >
            D
          </span>
        </div>
        <div
          data-loader-shadow
          className={cn(
            "rounded-full bg-[var(--foreground)]/20 blur-[2px]",
            compact ? "mt-1.5 h-1.5 w-7" : "mt-2.5 h-2 w-10"
          )}
        />
      </div>

      <div
        aria-hidden="true"
        style={{
          fontFamily: 'var(--font-brand), "DynaPuff", cursive, sans-serif',
        }}
        className={cn(
          "flex items-center gap-[1px] font-bold tracking-tight text-[var(--foreground)]",
          compact ? "text-sm" : "text-lg"
        )}
      >
        {WORDMARK_LETTERS.map((letter, idx) => (
          <span
            key={`${letter}-${idx}`}
            data-loader-letter
            className="inline-block will-change-transform"
          >
            {letter}
          </span>
        ))}
      </div>

      {showSubtitle && (
        <span className="text-xs font-medium text-[var(--muted-foreground)]">
          {label}
        </span>
      )}
    </div>
  );
}
