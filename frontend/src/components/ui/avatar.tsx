"use client";

import { useMemo, useState } from "react";
import {
  parseDoodlePayload,
  strokePointsToSvgPath,
} from "@/components/doodle/doodle-canvas-modal";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import { dicebearUrl } from "@/lib/dicebear";
import { cn } from "@/lib/utils";
import { useAvatarMakeoverStore } from "@/store/makeover-store";

export function Avatar({
  userId,
  name,
  src,
  gender,
  initials,
  className,
  colorClass,
  makeoverStrokesJson,
}: {
  userId?: string | null;
  name: string;
  src?: string | null;
  gender?: string | null;
  initials?: string;
  className?: string;
  colorClass?: string;
  makeoverStrokesJson?: string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const storeMakeoverStrokes = useAvatarMakeoverStore((state) =>
    userId ? state.byUserId[userId]?.strokesJson : undefined
  );
  const activeOverlayJson =
    makeoverStrokesJson !== undefined ? makeoverStrokesJson : storeMakeoverStrokes;

  const parsedOverlay = useMemo(
    () => parseDoodlePayload(activeOverlayJson),
    [activeOverlayJson]
  );

  const uploadedSrc = src ? resolveBackendMediaUrl(src) : null;
  const useUploaded = Boolean(uploadedSrc && failedSrc !== uploadedSrc);
  const toonFallbackSrc = dicebearUrl(name, gender ?? null);
  const resolvedSrc = useUploaded
    ? uploadedSrc
    : failedSrc !== toonFallbackSrc
      ? toonFallbackSrc
      : null;
  const showImage = Boolean(resolvedSrc);

  const computedInitials =
    initials ||
    name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();

  const overlaySvg = parsedOverlay ? (
    <svg
      viewBox={`0 0 ${parsedOverlay.width} ${parsedOverlay.height}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full rounded-full"
    >
      {parsedOverlay.strokes.map((stroke, idx) => (
        <path
          key={idx}
          d={strokePointsToSvgPath(stroke.points)}
          fill="none"
          stroke={stroke.color}
          strokeOpacity={typeof stroke.opacity === "number" ? stroke.opacity : 1}
          strokeWidth={stroke.size}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  ) : null;

  if (showImage && resolvedSrc) {
    if (!overlaySvg) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(resolvedSrc)}
          className={cn(
            "inline-block shrink-0 rounded-full object-cover ring-2 ring-[var(--surface)]",
            className
          )}
        />
      );
    }

    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 overflow-hidden rounded-full ring-2 ring-[var(--surface)]",
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(resolvedSrc)}
          className="h-full w-full rounded-full object-cover"
        />
        {overlaySvg}
      </span>
    );
  }

  // Fallback: initials (only reached if DiceBear also fails)
  if (!overlaySvg) {
    return (
      <div
        role="img"
        aria-label={name}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-[var(--surface)] select-none",
          colorClass ??
            "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
          className
        )}
      >
        {computedInitials}
      </div>
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ring-2 ring-[var(--surface)] select-none",
        colorClass ??
          "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
        className
      )}
    >
      {computedInitials}
      {overlaySvg}
    </span>
  );
}
