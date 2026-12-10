"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import { resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export function GroupAvatar({
  avatarUrl,
  title,
  className,
  iconClassName,
}: {
  avatarUrl?: string | null;
  title: string;
  className?: string;
  iconClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = avatarUrl ? resolveBackendMediaUrl(avatarUrl) : null;

  if (resolvedSrc && failedSrc !== resolvedSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resolvedSrc}
        alt={title}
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
    <div
      role="img"
      aria-label={title}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]",
        className
      )}
    >
      <Users className={cn("h-5 w-5", iconClassName)} />
    </div>
  );
}
