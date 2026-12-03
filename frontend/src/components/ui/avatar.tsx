import { cn } from "@/lib/utils";

export function Avatar({
  name,
  initials,
  className,
  colorClass = "bg-violet-100 text-violet-800",
}: {
  name: string;
  initials?: string;
  className?: string;
  colorClass?: string;
}) {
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
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-white select-none",
        colorClass,
        className
      )}
    >
      {computedInitials}
    </div>
  );
}

