import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const nearbyCardSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  age: z.number().nullable().optional(),
  distanceLabel: z.string(),
  approximateDistanceMeters: z.number(),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  interests: z.array(z.string()),
  sharedInterests: z.array(z.string()),
  availabilityStatus: z.string().nullable().optional(),
  isFriend: z.boolean(),
  gender: z.string().nullable().optional(),
  profession: z.string().nullable().optional(),
  education: z.string().nullable().optional(),
  languages: z.array(z.string()).optional().default([]),
  viewerReaction: z.enum(["LIKE", "DISLIKE"]).nullable().optional(),
});

export const nearbyMapMarkerSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  age: z.number().nullable().optional(),
  approximateLatitude: z.number(),
  approximateLongitude: z.number(),
  distanceLabel: z.string(),
  avatarUrl: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  sharedInterests: z.array(z.string()),
});

export const nearbySearchResponseSchema = z.object({
  items: z.array(nearbyCardSchema),
  page: z.number(),
  size: z.number(),
  totalReturned: z.number(),
});

export const nearbyMapResponseSchema = z.object({
  centerLatitude: z.number(),
  centerLongitude: z.number(),
  radiusKm: z.number(),
  totalNearbyCount: z.number(),
  markers: z.array(nearbyMapMarkerSchema),
});

export const directoryPersonSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  gender: z.string().nullable().optional(),
  age: z.number().nullable().optional(),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  areaLabel: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  interests: z.array(z.string()),
  sharedInterests: z.array(z.string()),
  isFriend: z.boolean(),
});

export const peopleDirectoryResponseSchema = z.object({
  items: z.array(directoryPersonSchema),
  page: z.number(),
  size: z.number(),
  totalReturned: z.number(),
});

export type NearbyCardDto = z.infer<typeof nearbyCardSchema>;
export type NearbyMapMarkerDto = z.infer<typeof nearbyMapMarkerSchema>;
export type NearbySearchResponse = z.infer<typeof nearbySearchResponseSchema>;
export type NearbyMapResponse = z.infer<typeof nearbyMapResponseSchema>;
export type DirectoryPersonDto = z.infer<typeof directoryPersonSchema>;
export type PeopleDirectoryResponse = z.infer<typeof peopleDirectoryResponseSchema>;

export interface DiscoveryQueryParams {
  radiusKm?: number;
  interest?: string;
  minAge?: number;
  maxAge?: number;
  query?: string;
  page?: number;
  size?: number;
}

function toQueryString(params: DiscoveryQueryParams): string {
  const sp = new URLSearchParams();
  if (params.radiusKm !== undefined) sp.set("radiusKm", String(params.radiusKm));
  if (params.interest && params.interest !== "All")
    sp.set("interest", params.interest);
  if (params.minAge) sp.set("minAge", String(params.minAge));
  if (params.maxAge) sp.set("maxAge", String(params.maxAge));
  if (params.query?.trim()) sp.set("query", params.query.trim());
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.size !== undefined) sp.set("size", String(params.size));
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchNearbyCards(
  params: DiscoveryQueryParams
): Promise<NearbySearchResponse> {
  const data = await apiFetch<unknown>(
    `/api/v1/discovery/nearby${toQueryString(params)}`,
    { cache: "no-store" }
  );
  return nearbySearchResponseSchema.parse(data);
}

export async function fetchNearbyMap(
  params: DiscoveryQueryParams
): Promise<NearbyMapResponse> {
  const data = await apiFetch<unknown>(
    `/api/v1/discovery/nearby/map${toQueryString(params)}`,
    { cache: "no-store" }
  );
  return nearbyMapResponseSchema.parse(data);
}

export async function fetchPeopleDirectory(params?: {
  query?: string;
  page?: number;
  size?: number;
}): Promise<PeopleDirectoryResponse> {
  const sp = new URLSearchParams();
  if (params?.query?.trim()) sp.set("query", params.query.trim());
  if (params?.page !== undefined) sp.set("page", String(params.page));
  if (params?.size !== undefined) sp.set("size", String(params.size));
  const qs = sp.toString();
  const data = await apiFetch<unknown>(
    `/api/v1/discovery/people${qs ? `?${qs}` : ""}`,
    { cache: "no-store" }
  );
  return peopleDirectoryResponseSchema.parse(data);
}

export const profileReactionResponseSchema = z.object({
  targetUserId: z.string(),
  reaction: z.enum(["LIKE", "DISLIKE"]),
});

export type ProfileReactionType = "LIKE" | "DISLIKE";
export type ProfileReactionResponse = z.infer<
  typeof profileReactionResponseSchema
>;

export async function reactToProfile(
  targetUserId: string,
  reaction: ProfileReactionType
): Promise<ProfileReactionResponse> {
  const data = await apiFetch<unknown>(
    `/api/v1/discovery/profiles/${targetUserId}/reaction`,
    {
      method: "POST",
      body: JSON.stringify({ reaction }),
    }
  );
  return profileReactionResponseSchema.parse(data);
}

