import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const avatarMakeoverStatusSchema = z.enum([
  "PENDING",
  "ACTIVE",
  "DISMISSED",
  "EXPIRED",
]);

export const avatarMakeoverViewSchema = z.object({
  id: z.string(),
  targetUserId: z.string(),
  artistUserId: z.string(),
  artistDisplayName: z.string(),
  artistUsername: z.string(),
  artistAvatarUrl: z.string().nullable().optional(),
  artistGender: z.string().nullable().optional(),
  strokesJson: z.string(),
  status: avatarMakeoverStatusSchema,
  expiresAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const myAvatarMakeoversResponseSchema = z.object({
  active: avatarMakeoverViewSchema.nullable().optional(),
  pending: z.array(avatarMakeoverViewSchema),
});

export const userActiveMakeoverResponseSchema = z.object({
  active: avatarMakeoverViewSchema.nullable().optional(),
  canDoodleAvatar: z.boolean(),
});

export const activeAvatarMakeoverSummarySchema = z.object({
  targetUserId: z.string(),
  makeoverId: z.string(),
  artistUserId: z.string(),
  artistDisplayName: z.string(),
  artistUsername: z.string(),
  strokesJson: z.string(),
  expiresAt: z.string(),
});

export type AvatarMakeoverStatus = z.infer<typeof avatarMakeoverStatusSchema>;
export type AvatarMakeoverViewDto = z.infer<typeof avatarMakeoverViewSchema>;
export type MyAvatarMakeoversResponseDto = z.infer<
  typeof myAvatarMakeoversResponseSchema
>;
export type UserActiveMakeoverResponseDto = z.infer<
  typeof userActiveMakeoverResponseSchema
>;
export type ActiveAvatarMakeoverSummaryDto = z.infer<
  typeof activeAvatarMakeoverSummarySchema
>;

export async function fetchMyAvatarMakeovers(): Promise<MyAvatarMakeoversResponseDto> {
  const data = await apiFetch<unknown>("/api/v1/avatar-makeovers/me", {
    cache: "no-store",
  });
  return myAvatarMakeoversResponseSchema.parse(data);
}

export async function fetchActiveAvatarMakeoverMap(): Promise<
  ActiveAvatarMakeoverSummaryDto[]
> {
  const data = await apiFetch<unknown>("/api/v1/avatar-makeovers/active-map", {
    cache: "no-store",
  });
  return z.array(activeAvatarMakeoverSummarySchema).parse(data);
}

export async function fetchUserAvatarMakeover(
  userId: string
): Promise<UserActiveMakeoverResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/avatar-makeovers/users/${userId}`,
    { cache: "no-store" }
  );
  return userActiveMakeoverResponseSchema.parse(data);
}

export async function sendAvatarMakeover(
  targetUserId: string,
  strokesJson: string
): Promise<AvatarMakeoverViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/avatar-makeovers/users/${targetUserId}`,
    {
      method: "POST",
      body: JSON.stringify({ strokesJson }),
    }
  );
  return avatarMakeoverViewSchema.parse(data);
}

export async function activateAvatarMakeover(
  makeoverId: string
): Promise<MyAvatarMakeoversResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/avatar-makeovers/${makeoverId}/activate`,
    { method: "POST" }
  );
  return myAvatarMakeoversResponseSchema.parse(data);
}

export async function dismissAvatarMakeover(
  makeoverId: string
): Promise<MyAvatarMakeoversResponseDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/avatar-makeovers/${makeoverId}/dismiss`,
    { method: "POST" }
  );
  return myAvatarMakeoversResponseSchema.parse(data);
}

export async function clearActiveAvatarMakeover(): Promise<MyAvatarMakeoversResponseDto> {
  const data = await apiFetch<unknown>("/api/v1/avatar-makeovers/me/active", {
    method: "DELETE",
  });
  return myAvatarMakeoversResponseSchema.parse(data);
}
