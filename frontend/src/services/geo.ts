import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const placePoiSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  tagLabel: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  subtitle: z.string().optional().default(""),
});

export const nearbyPlacesResponseSchema = z.object({
  centerLatitude: z.number(),
  centerLongitude: z.number(),
  radiusMeters: z.number(),
  places: z.array(placePoiSchema),
});

export const walkingRouteResponseSchema = z.object({
  distanceMeters: z.number(),
  durationSeconds: z.number(),
  routed: z.boolean(),
  coordinates: z.array(z.tuple([z.number(), z.number()])),
});

export type PlacePoiDto = z.infer<typeof placePoiSchema>;
export type NearbyPlacesResponse = z.infer<typeof nearbyPlacesResponseSchema>;
export type WalkingRouteResponse = z.infer<typeof walkingRouteResponseSchema>;

export async function fetchNearbyPlaces(
  lat: number,
  lng: number,
  radiusMeters = 1200
): Promise<NearbyPlacesResponse> {
  const sp = new URLSearchParams({
    lat: lat.toFixed(5),
    lng: lng.toFixed(5),
    radiusMeters: String(radiusMeters),
  });
  const data = await apiFetch<unknown>(`/api/v1/geo/places?${sp.toString()}`, {
    cache: "no-store",
  });
  return nearbyPlacesResponseSchema.parse(data);
}

export async function searchGeoPlaces(
  query: string,
  lat?: number,
  lng?: number
): Promise<PlacePoiDto[]> {
  const sp = new URLSearchParams({ q: query.trim() });
  if (lat !== undefined && lng !== undefined) {
    sp.set("lat", lat.toFixed(5));
    sp.set("lng", lng.toFixed(5));
  }
  const data = await apiFetch<unknown>(`/api/v1/geo/search?${sp.toString()}`, {
    cache: "no-store",
  });
  return z.array(placePoiSchema).parse(data);
}

export async function fetchActivityPlaceSuggestions(
  category: string,
  lat: number,
  lng: number
): Promise<PlacePoiDto[]> {
  const sp = new URLSearchParams({
    category: category.trim() || "HANGOUT",
    lat: lat.toFixed(5),
    lng: lng.toFixed(5),
  });
  const data = await apiFetch<unknown>(`/api/v1/geo/suggestions?${sp.toString()}`, {
    cache: "no-store",
  });
  return z.array(placePoiSchema).parse(data);
}

export async function fetchWalkingRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): Promise<WalkingRouteResponse> {
  const sp = new URLSearchParams({
    fromLat: fromLat.toFixed(6),
    fromLng: fromLng.toFixed(6),
    toLat: toLat.toFixed(6),
    toLng: toLng.toFixed(6),
  });
  const data = await apiFetch<unknown>(`/api/v1/geo/walking-route?${sp.toString()}`, {
    cache: "no-store",
  });
  return walkingRouteResponseSchema.parse(data);
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const earthRadiusMeters = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "";
  if (meters < 25) return "Arrived (<25 m)";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatWalkEtaLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "<1 min walk";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `~${mins} min walk`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `~${hrs}h ${rem}m walk` : `~${hrs}h walk`;
}
