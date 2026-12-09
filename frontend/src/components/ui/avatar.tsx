"use client";

import { useState } from "react";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import { dicebearUrl } from "@/lib/dicebear";
import { cn } from "@/lib/utils";

export function Avatar({
  name,
  src,
  gender,
  initials,
  className,
  colorClass,
}: {
  name: string;
  src?: string | null;
  gender?: string | null;
  initials?: string;
  className?: string;
  colorClass?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const uploadedSrc = src ? resolveBackendMediaUrl(src) : null;
  const useUploaded = Boolean(uploadedSrc && failedSrc !== uploadedSrc);
  const toonFallbackSrc = dicebearUrl(name, gender ?? null);
  const resolvedSrc = useUploaded
    ? uploadedSrc
    : failedSrc !== toonFallbackSrc
      ? toonFallbackSrc
      : null;
  const showImage = Boolean(resolvedSrc);

  if (showImage && resolvedSrc) {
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

  // Fallback: initials (only reached if DiceBear also fails)
  const computedInitials =
    initials ||
    name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <div
      role="img"
      aria-label={name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-[var(--surface)] select-none",
        colorClass ?? "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
        className
      )}
    >
      {computedInitials}
    </div>
  );
}
