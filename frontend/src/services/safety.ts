import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

export const reportTargetTypeSchema = z.enum([
  "USER",
  "POST",
  "COMMENT",
  "MESSAGE",
]);

export const reportStatusSchema = z.enum([
  "OPEN",
  "UNDER_REVIEW",
  "RESOLVED",
  "DISMISSED",
]);

export const blockedUserSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  blockedAt: z.string(),
});

export const reportViewSchema = z.object({
  id: z.string(),
  reporterId: z.string(),
  targetType: reportTargetTypeSchema,
  targetId: z.string(),
  reason: z.string(),
  details: z.string().nullable().optional(),
  status: reportStatusSchema,
  reviewedBy: z.string().nullable().optional(),
  reviewedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export type ReportTargetType = z.infer<typeof reportTargetTypeSchema>;
export type ReportStatus = z.infer<typeof reportStatusSchema>;
export type BlockedUserSummaryDto = z.infer<typeof blockedUserSummarySchema>;
export type ReportViewDto = z.infer<typeof reportViewSchema>;

export async function fetchBlockedUsers(): Promise<BlockedUserSummaryDto[]> {
  const data = await apiFetch<unknown>("/api/v1/blocks", { cache: "no-store" });
  return z.array(blockedUserSummarySchema).parse(data);
}

export async function blockUser(
  targetUserId: string
): Promise<BlockedUserSummaryDto> {
  const data = await apiFetch<unknown>(`/api/v1/blocks/${targetUserId}`, {
    method: "POST",
  });
  return blockedUserSummarySchema.parse(data);
}

export async function unblockUser(targetUserId: string): Promise<void> {
  await apiFetch<void>(`/api/v1/blocks/${targetUserId}`, {
    method: "DELETE",
  });
}

export async function submitReport(payload: {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<ReportViewDto> {
  const data = await apiFetch<unknown>("/api/v1/reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return reportViewSchema.parse(data);
}
