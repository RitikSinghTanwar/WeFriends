import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { UserProfileClient } from "./user-profile-client";

export function generateStaticParams() {
  return [{ id: "demo" }];
}

export default function UserProfilePage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <UserProfileClient />
    </Suspense>
  );
}
