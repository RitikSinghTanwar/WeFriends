"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DoodleLoader } from "@/components/ui/doodle-loader";
import { useCurrentUser } from "@/hooks/use-auth";

export function PublicAuthGuard() {
  const router = useRouter();
  const { data: currentUser, isLoading } = useCurrentUser();

  useEffect(() => {
    if (!isLoading && currentUser) {
      router.replace("/discover");
    }
  }, [currentUser, isLoading, router]);

  if (!isLoading && currentUser) {
    return (
      <div className="fixed inset-0 z-[120]">
        <DoodleLoader fullScreen label="Returning to Doodle..." />
      </div>
    );
  }

  return null;
}
