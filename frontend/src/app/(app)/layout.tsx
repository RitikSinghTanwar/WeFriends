import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { DoodleLoader } from "@/components/ui/doodle-loader";

export default function AuthenticatedShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<DoodleLoader fullScreen />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
