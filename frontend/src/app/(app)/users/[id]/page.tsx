import { UserProfileClient } from "./user-profile-client";

export function generateStaticParams() {
  return [{ id: "demo" }];
}

export default function UserProfilePage() {
  return <UserProfileClient />;
}
