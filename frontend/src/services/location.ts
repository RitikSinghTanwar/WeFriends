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
  expiresAt: z.string().nullable().optional(),
  inDeadZone: z.boolean().optional().default(false),
  deadZoneLabel: z.string().nullable().optional(),
});

export const deadZoneSchema = z.object({
  id: z.string(),
  label: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  radiusMeters: z.number(),
  enabled: z.boolean(),
  createdAt: z.string(),
});

export type LocationPreferences = z.infer<typeof locationPreferencesSchema>;
export type LocationUpdateResponse = z.infer<
  typeof locationUpdateResponseSchema
>;
export type DeadZoneDto = z.infer<typeof deadZoneSchema>;

export async function fetchDeadZones(): Promise<DeadZoneDto[]> {
  const data = await apiFetch<unknown>("/api/v1/location/dead-zones", {
    cache: "no-store",
  });
  return z.array(deadZoneSchema).parse(data);
}

export async function createDeadZone(payload: {
  label: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}): Promise<DeadZoneDto> {
  const data = await apiFetch<unknown>("/api/v1/location/dead-zones", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return deadZoneSchema.parse(data);
}

export async function toggleDeadZone(zoneId: string): Promise<DeadZoneDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/location/dead-zones/${zoneId}/toggle`,
    { method: "PATCH" }
  );
  return deadZoneSchema.parse(data);
}

export async function deleteDeadZone(zoneId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/location/dead-zones/${zoneId}`, {
    method: "DELETE",
  });
}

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

