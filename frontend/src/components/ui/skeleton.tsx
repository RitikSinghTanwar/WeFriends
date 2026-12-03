import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-violet-100/80 dark:bg-zinc-900",
        className
      )}
    />
  );
}

