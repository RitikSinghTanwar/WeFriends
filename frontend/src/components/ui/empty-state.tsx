import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  badge,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  badge?: string;
}) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--primary)]">
        <Icon className="h-6 w-6" />
      </div>
      {badge && (
        <span className="mt-4 rounded-full bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
          {badge}
        </span>
      )}
      <h2 className="mt-3 text-lg font-semibold text-[var(--foreground)]">
        {title}
      </h2>
      {description && (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--muted-foreground)]">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

