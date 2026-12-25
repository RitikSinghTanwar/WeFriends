import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const notificationTypeSchema = z.enum([
  "FRIEND_REQUEST",
  "FRIEND_ACCEPTED",
  "DIRECT_MESSAGE",
  "POST_COMMENT",
  "POST_LIKE",
  "PROFILE_LIKE",
  "AVATAR_MAKEOVER",
  "MYSTERY_SKETCH_REVEAL",
]);

export const notificationViewSchema = z.object({
  id: z.string(),
  type: notificationTypeSchema,
  actorId: z.string().nullable().optional(),
  actorDisplayName: z.string(),
  actorAvatarUrl: z.string().nullable().optional(),
  referenceType: z.string().nullable().optional(),
  referenceId: z.string().nullable().optional(),
  title: z.string(),
  body: z.string().nullable().optional(),
  read: z.boolean(),
  readAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const notificationPageResponseSchema = z.object({
  items: z.array(notificationViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
  unreadCount: z.number(),
});

export const notificationPreferencesSchema = z.object({
  friendRequests: z.boolean(),
  messages: z.boolean(),
  postActivity: z.boolean(),
  pushEnabled: z.boolean(),
});

export type NotificationType = z.infer<typeof notificationTypeSchema>;
export type NotificationViewDto = z.infer<typeof notificationViewSchema>;
export type NotificationPageResponseDto = z.infer<
  typeof notificationPageResponseSchema
>;
export type NotificationPreferencesDto = z.infer<
  typeof notificationPreferencesSchema
>;

export async function fetchNotifications(
  page = 0,
  size = 20
): Promise<NotificationPageResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/notifications?page=${page}&size=${size}`,
    { cache: "no-store" }
  );
  return notificationPageResponseSchema.parse(data);
}

export async function fetchNotificationUnreadCount(): Promise<number> {
  const data = await apiFetch<unknown>("/api/v1/notifications/unread-count", {
    cache: "no-store",
  });
  return z.object({ unreadCount: z.number() }).parse(data).unreadCount;
}

export async function markNotificationRead(
  notificationId: string
): Promise<NotificationViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/notifications/${notificationId}/read`,
    { method: "POST" }
  );
  return notificationViewSchema.parse(data);
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch<void>("/api/v1/notifications/read-all", {
    method: "POST",
  });
}

export async function fetchNotificationPreferences(): Promise<NotificationPreferencesDto> {
  const data = await apiFetch<unknown>("/api/v1/notifications/preferences", {
    cache: "no-store",
  });
  return notificationPreferencesSchema.parse(data);
}

export async function updateNotificationPreferences(
  payload: NotificationPreferencesDto
): Promise<NotificationPreferencesDto> {
  const data = await apiFetch<unknown>("/api/v1/notifications/preferences", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return notificationPreferencesSchema.parse(data);
}
