import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const friendRequestStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
]);

export const friendRequestViewSchema = z.object({
  requestId: z.string(),
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  status: friendRequestStatusSchema,
  createdAt: z.string(),
});

export const friendSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  friendsSince: z.string(),
});

export const relationshipStateSchema = z.enum([
  "SELF",
  "FRIENDS",
  "REQUEST_SENT",
  "REQUEST_RECEIVED",
  "NONE",
]);

export const relationshipStatusSchema = z.object({
  targetUserId: z.string(),
  status: relationshipStateSchema,
  pendingRequestId: z.string().nullable().optional(),
});

export const relationshipEventTypeSchema = z.enum([
  "REQUEST_SENT",
  "REQUEST_ACCEPTED",
  "REQUEST_REJECTED",
  "REQUEST_CANCELLED",
  "FRIEND_REMOVED",
]);

export const relationshipSyncEventSchema = z.object({
  eventType: relationshipEventTypeSchema,
  requestId: z.string().nullable().optional(),
  actorId: z.string(),
  targetUserId: z.string(),
  occurredAt: z.string(),
});

export type FriendRequestViewDto = z.infer<typeof friendRequestViewSchema>;
export type FriendSummaryDto = z.infer<typeof friendSummarySchema>;
export type RelationshipState = z.infer<typeof relationshipStateSchema>;
export type RelationshipStatusDto = z.infer<typeof relationshipStatusSchema>;
export type RelationshipSyncEventDto = z.infer<typeof relationshipSyncEventSchema>;

export async function fetchFriends(): Promise<FriendSummaryDto[]> {
  const data = await apiFetch<unknown>("/api/v1/friends", {
    cache: "no-store",
  });
  return z.array(friendSummarySchema).parse(data);
}

export async function removeFriend(friendUserId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/friends/${friendUserId}`, {
    method: "DELETE",
  });
}

export async function fetchMutualFriends(
  targetUserId: string
): Promise<FriendSummaryDto[]> {
  const data = await apiFetch<unknown>(`/api/v1/friends/mutual/${targetUserId}`, {
    cache: "no-store",
  });
  return z.array(friendSummarySchema).parse(data);
}

export async function fetchRelationshipStatus(
  targetUserId: string
): Promise<RelationshipStatusDto> {
  const data = await apiFetch<unknown>(`/api/v1/friends/status/${targetUserId}`, {
    cache: "no-store",
  });
  return relationshipStatusSchema.parse(data);
}

export async function fetchReceivedFriendRequests(): Promise<
  FriendRequestViewDto[]
> {
  const data = await apiFetch<unknown>("/api/v1/friend-requests/received", {
    cache: "no-store",
  });
  return z.array(friendRequestViewSchema).parse(data);
}

export async function fetchSentFriendRequests(): Promise<
  FriendRequestViewDto[]
> {
  const data = await apiFetch<unknown>("/api/v1/friend-requests/sent", {
    cache: "no-store",
  });
  return z.array(friendRequestViewSchema).parse(data);
}

export async function sendFriendRequest(
  targetUserId: string
): Promise<FriendRequestViewDto> {
  const data = await apiFetch<unknown>("/api/v1/friend-requests", {
    method: "POST",
    body: JSON.stringify({ targetUserId }),
  });
  return friendRequestViewSchema.parse(data);
}

export async function acceptFriendRequest(
  requestId: string
): Promise<FriendRequestViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/friend-requests/${requestId}/accept`,
    {
      method: "POST",
    }
  );
  return friendRequestViewSchema.parse(data);
}

export async function rejectFriendRequest(
  requestId: string
): Promise<FriendRequestViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/friend-requests/${requestId}/reject`,
    {
      method: "POST",
    }
  );
  return friendRequestViewSchema.parse(data);
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/friend-requests/${requestId}`, {
    method: "DELETE",
  });
}
