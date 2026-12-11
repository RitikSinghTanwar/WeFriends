import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const pinCategorySchema = z.string();

export type PinCategory = string;

export const activityPinViewSchema = z.object({
  id: z.string(),
  creatorId: z.string(),
  creatorDisplayName: z.string(),
  creatorAvatarUrl: z.string().nullable().optional(),
  creatorGender: z.string().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  title: z.string(),
  category: z.string(),
  approximateLatitude: z.number(),
  approximateLongitude: z.number(),
  areaLabel: z.string().nullable().optional(),
  distanceLabel: z.string(),
  participantCount: z.number(),
  maxParticipants: z.number(),
  joinedByViewer: z.boolean(),
  mine: z.boolean(),
  expiresAt: z.string(),
  createdAt: z.string(),
});

export const joinActivityPinResponseSchema = z.object({
  pinId: z.string(),
  conversationId: z.string().nullable().optional(),
  participantCount: z.number(),
  joined: z.boolean(),
});

export type ActivityPinDto = z.infer<typeof activityPinViewSchema>;
export type JoinActivityPinResponseDto = z.infer<
  typeof joinActivityPinResponseSchema
>;

export async function fetchNearbyActivityPins(
  radiusKm = 10
): Promise<ActivityPinDto[]> {
  const data = await apiFetch<unknown>(
    `/api/v1/pins/nearby?radiusKm=${radiusKm}`,
    { cache: "no-store" }
  );
  return z.array(activityPinViewSchema).parse(data);
}

export async function createActivityPin(payload: {
  title: string;
  category: PinCategory;
  latitude: number;
  longitude: number;
  areaLabel?: string;
  durationMinutes: number;
  maxParticipants: number;
}): Promise<ActivityPinDto> {
  const data = await apiFetch<unknown>("/api/v1/pins", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return activityPinViewSchema.parse(data);
}

export async function joinActivityPin(
  pinId: string
): Promise<JoinActivityPinResponseDto> {
  const data = await apiFetch<unknown>(`/api/v1/pins/${pinId}/join`, {
    method: "POST",
  });
  return joinActivityPinResponseSchema.parse(data);
}

export async function updateActivityPin(
  pinId: string,
  payload: {
    title: string;
    category: PinCategory;
    latitude?: number;
    longitude?: number;
    areaLabel?: string;
    durationMinutes?: number;
    maxParticipants: number;
  }
): Promise<ActivityPinDto> {
  const data = await apiFetch<unknown>(`/api/v1/pins/${pinId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return activityPinViewSchema.parse(data);
}

export async function deleteActivityPin(pinId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/pins/${pinId}`, {
    method: "DELETE",
  });
}
