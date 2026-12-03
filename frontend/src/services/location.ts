import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const locationPreferencesSchema = z.object({
  sharingEnabled: z.boolean(),
  defaultRadiusKm: z.number(),
  precisionMode: z.enum(["APPROXIMATE", "CITY_ONLY"]),
  ttlMinutes: z.number(),
  hasActiveLocation: z.boolean(),
  expiresAt: z.string().nullable().optional(),
});

export const locationUpdateResponseSchema = z.object({
  active: z.boolean(),
  updatedAt: z.string(),
  expiresAt: z.string(),
});

export type LocationPreferences = z.infer<typeof locationPreferencesSchema>;
export type LocationUpdateResponse = z.infer<
  typeof locationUpdateResponseSchema
>;

export async function fetchLocationPreferences(): Promise<LocationPreferences> {
  const data = await apiFetch<unknown>("/api/v1/location/preferences", {
    cache: "no-store",
  });
  return locationPreferencesSchema.parse(data);
}

export async function updateLocationPreferences(payload: {
  sharingEnabled: boolean;
  defaultRadiusKm: number;
  precisionMode: "APPROXIMATE" | "CITY_ONLY";
  ttlMinutes: number;
}): Promise<LocationPreferences> {
  const data = await apiFetch<unknown>("/api/v1/location/preferences", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return locationPreferencesSchema.parse(data);
}

export async function updateMyLocation(payload: {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}): Promise<LocationUpdateResponse> {
  const data = await apiFetch<unknown>("/api/v1/location/me", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return locationUpdateResponseSchema.parse(data);
}

export async function clearMyLocation(): Promise<void> {
  await apiFetch<void>("/api/v1/location/me", { method: "DELETE" });
}

