import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const healthResponseSchema = z.object({
  status: z.string(),
  service: z.string(),
  timestamp: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export async function fetchBackendHealth(): Promise<HealthResponse> {
  const data = await apiFetch<unknown>("/api/v1/health", {
    cache: "no-store",
  });
  return healthResponseSchema.parse(data);
}

