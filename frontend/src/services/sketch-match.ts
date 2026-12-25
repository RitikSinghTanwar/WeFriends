import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const mysterySketchStatusSchema = z.enum([
  "WAITING",
  "DRAWING",
  "VOTING",
  "REVEALED",
  "PASSED",
  "EXPIRED",
]);

export const revealedPartnerSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  username: z.string(),
  age: z.number().nullable().optional(),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  distanceLabel: z.string(),
  interests: z.array(z.string()),
  isFriend: z.boolean(),
});

export const mysterySketchViewSchema = z.object({
  id: z.string(),
  status: mysterySketchStatusSchema,
  prompt: z.string(),
  strokesJson: z.string(),
  myRole: z.string(),
  partnerJoined: z.boolean(),
  myRevealVote: z.boolean().nullable().optional(),
  partnerRevealVote: z.boolean().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  radiusKm: z.number(),
  drawingEndsAt: z.string().nullable().optional(),
  expiresAt: z.string(),
  createdAt: z.string(),
  partnerProfile: revealedPartnerSummarySchema.nullable().optional(),
});

export const currentSketchResponseSchema = z.object({
  session: mysterySketchViewSchema.nullable().optional(),
});

export type MysterySketchStatus = z.infer<typeof mysterySketchStatusSchema>;
export type RevealedPartnerSummaryDto = z.infer<
  typeof revealedPartnerSummarySchema
>;
export type MysterySketchViewDto = z.infer<typeof mysterySketchViewSchema>;

export async function fetchCurrentSketchMatch(): Promise<MysterySketchViewDto | null> {
  const data = await apiFetch<unknown>("/api/v1/sketch-matches/current", {
    cache: "no-store",
  });
  return currentSketchResponseSchema.parse(data).session ?? null;
}

export async function fetchSketchMatchSession(
  sessionId: string
): Promise<MysterySketchViewDto> {
  const data = await apiFetch<unknown>(`/api/v1/sketch-matches/${sessionId}`, {
    cache: "no-store",
  });
  return mysterySketchViewSchema.parse(data);
}

export async function joinSketchMatchQueue(
  radiusKm: number
): Promise<MysterySketchViewDto> {
  const data = await apiFetch<unknown>("/api/v1/sketch-matches/queue", {
    method: "POST",
    body: JSON.stringify({ radiusKm }),
  });
  return mysterySketchViewSchema.parse(data);
}

export async function appendSketchMatchStroke(
  sessionId: string,
  strokeJson: string
): Promise<MysterySketchViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/sketch-matches/${sessionId}/stroke`,
    {
      method: "POST",
      body: JSON.stringify({ strokeJson }),
    }
  );
  return mysterySketchViewSchema.parse(data);
}

export async function completeSketchMatchDrawing(
  sessionId: string
): Promise<MysterySketchViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/sketch-matches/${sessionId}/complete-drawing`,
    {
      method: "POST",
    }
  );
  return mysterySketchViewSchema.parse(data);
}

export async function voteSketchMatchReveal(
  sessionId: string,
  reveal: boolean
): Promise<MysterySketchViewDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/sketch-matches/${sessionId}/vote`,
    {
      method: "POST",
      body: JSON.stringify({ reveal }),
    }
  );
  return mysterySketchViewSchema.parse(data);
}

export async function leaveSketchMatch(sessionId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/sketch-matches/${sessionId}/leave`, {
    method: "POST",
  });
}
