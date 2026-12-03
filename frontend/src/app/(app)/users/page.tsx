import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { UserProfileClient } from "./[id]/user-profile-client";

export default function UserProfileQueryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <UserProfileClient />
    </Suspense>
  );
}
