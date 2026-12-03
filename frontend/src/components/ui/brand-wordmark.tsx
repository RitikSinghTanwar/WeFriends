import { cn } from "@/lib/utils";

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      style={{
        fontFamily: 'var(--font-brand), "DynaPuff", cursive, sans-serif',
      }}
      className={cn(
        "inline-block font-bold leading-none tracking-tight select-none",
        className
      )}
    >
      Doodle
    </span>
  );
}
