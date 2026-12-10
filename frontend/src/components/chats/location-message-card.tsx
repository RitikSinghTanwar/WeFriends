"use client";

import { useEffect, useState } from "react";
import { ExternalLink, MapPin, Square } from "lucide-react";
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
  onStopSharing,
}: {
  location: LocationShareViewDto;
  isMine: boolean;
  stopping?: boolean;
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

  const isExpired =
    location.expired ||
    (location.expiresAt ? new Date(location.expiresAt).getTime() <= nowMs : true);
  const mapsHref = `https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=16/${location.latitude}/${location.longitude}`;

  return (
    <div className="min-w-[220px] space-y-2">
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl",
            isMine
              ? "bg-white/20 text-white"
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
            {location.label || "Live location"}
          </p>
          <p className="text-[11px] opacity-80">
            {isExpired
              ? "Live location ended"
              : `Live until ${formatIstShort(location.expiresAt)} IST`}
          </p>
          <p className="mt-0.5 text-[10px] opacity-70 tabular-nums">
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={mapsHref}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition",
            isMine
              ? "bg-white/20 text-white hover:bg-white/30"
              : "bg-[var(--surface)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--surface-muted)]"
          )}
        >
          <ExternalLink className="h-3 w-3" />
          Open Map
        </a>

        {isMine && !isExpired && onStopSharing && (
          <button
            type="button"
            disabled={stopping}
            onClick={onStopSharing}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition",
              isMine
                ? "bg-rose-500/85 text-white hover:bg-rose-500"
                : "bg-rose-500/15 text-rose-600"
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
