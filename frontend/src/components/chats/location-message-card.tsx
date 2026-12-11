"use client";

import { useEffect, useState } from "react";
import { ExternalLink, MapPin, Navigation, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LocationShareViewDto } from "@/services/chat";

function formatIstShort(iso?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function LocationMessageCard({
  location,
  isMine,
  stopping,
  onOpenLiveMap,
  onStopSharing,
}: {
  location: LocationShareViewDto;
  isMine: boolean;
  stopping?: boolean;
  onOpenLiveMap?: () => void;
  onStopSharing?: () => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (location.expired) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, [location.expired]);

  const isStaticPlace = Boolean(location.label?.startsWith("📍 "));
  const displayLabel = isStaticPlace
    ? location.label!.replace(/^📍\s*/, "")
    : location.label || "Live location";
  const isExpired =
    isStaticPlace ||
    location.expired ||
    (location.expiresAt ? new Date(location.expiresAt).getTime() <= nowMs : true);
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;

  return (
    <div className="min-w-[225px] space-y-2">
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl",
            isMine
              ? "border border-[var(--primary-foreground)]/20 bg-[var(--primary-foreground)]/12 text-[var(--primary-foreground)]"
              : "bg-[var(--primary)]/15 text-[var(--primary)]"
          )}
        >
          <MapPin className="h-4 w-4" />
          {!isExpired && (
            <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold">
            {displayLabel}
          </p>
          <p className="text-[11px] opacity-80">
            {isStaticPlace
              ? "Pinned place"
              : isExpired
                ? "Live location ended"
                : `Live until ${formatIstShort(location.expiresAt)} IST`}
          </p>
          <p className="mt-0.5 text-[10px] opacity-70 tabular-nums">
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {onOpenLiveMap && (
          <button
            type="button"
            onClick={onOpenLiveMap}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition",
              isMine
                ? "bg-[var(--primary-foreground)] text-[var(--primary)] hover:opacity-90"
                : "bg-[#2563eb] text-white hover:bg-[#1d4ed8]"
            )}
          >
            <Navigation className="h-3 w-3" />
            {isStaticPlace ? "Route Map" : isExpired ? "View Map" : "Live Map"}
          </button>
        )}

        <a
          href={mapsHref}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition",
            isMine
              ? "border border-[var(--primary-foreground)]/25 bg-[var(--primary-foreground)]/12 text-[var(--primary-foreground)] hover:bg-[var(--primary-foreground)]/20"
              : "bg-[var(--surface)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--surface-muted)]"
          )}
        >
          <ExternalLink className="h-3 w-3" />
          Google Maps
        </a>

        {isMine && !isExpired && onStopSharing && (
          <button
            type="button"
            disabled={stopping}
            onClick={onStopSharing}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition",
              isMine
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
            )}
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            Stop sharing
          </button>
        )}
      </div>
    </div>
  );
}
