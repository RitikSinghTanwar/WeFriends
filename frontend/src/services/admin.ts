import { z } from "zod";
import { apiFetch } from "@/lib/api-client";
import { interestSchema } from "@/services/profile";
import { reportStatusSchema, reportViewSchema, type ReportStatus } from "@/services/safety";

export const adminInterestSchema = interestSchema.extend({
  active: z.boolean(),
});

export type AdminInterestDto = z.infer<typeof adminInterestSchema>;

export const moderationActionTypeSchema = z.enum([
  "WARN",
  "SUSPEND",
  "BAN",
  "RESTORE",
  "REMOVE_CONTENT",
]);

export const adminStatsSchema = z.object({
  totalUsers: z.number(),
  activeUsers: z.number(),
  suspendedUsers: z.number(),
  bannedUsers: z.number(),
  openReports: z.number(),
  underReviewReports: z.number(),
});

export const adminUserSummarySchema = z.object({
  id: z.string(),
  email: z.string(),
  fullName: z.string(),
  city: z.string().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
});

export const adminUserPageSchema = z.object({
  items: z.array(adminUserSummarySchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export const adminReportPageSchema = z.object({
  items: z.array(reportViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export const auditLogViewSchema = z.object({
  id: z.string(),
  actorId: z.string().nullable().optional(),
  actorRole: z.string().nullable().optional(),
  action: z.string(),
  entityType: z.string().nullable().optional(),
  entityId: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

export const auditLogPageSchema = z.object({
  items: z.array(auditLogViewSchema),
  page: z.number(),
  size: z.number(),
  hasNext: z.boolean(),
});

export type ModerationActionType = z.infer<typeof moderationActionTypeSchema>;
export type AdminStatsDto = z.infer<typeof adminStatsSchema>;
export type AdminUserSummaryDto = z.infer<typeof adminUserSummarySchema>;
export type AdminUserPageDto = z.infer<typeof adminUserPageSchema>;
export type AdminReportPageDto = z.infer<typeof adminReportPageSchema>;
export type AuditLogPageDto = z.infer<typeof auditLogPageSchema>;

export async function fetchAdminStats(): Promise<AdminStatsDto> {
  const data = await apiFetch<unknown>("/api/v1/admin/stats", {
    cache: "no-store",
  });
  return adminStatsSchema.parse(data);
}

export async function searchAdminUsers(params: {
  query?: string;
  status?: string;
  page?: number;
  size?: number;
}): Promise<AdminUserPageDto> {
  const sp = new URLSearchParams();
  if (params.query?.trim()) sp.set("query", params.query.trim());
  if (params.status) sp.set("status", params.status);
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.size !== undefined) sp.set("size", String(params.size));
  const data = await apiFetch<unknown>(`/api/v1/admin/users?${sp.toString()}`, {
    cache: "no-store",
  });
  return adminUserPageSchema.parse(data);
}

export async function updateAdminUserStatus(
  userId: string,
  payload: {
    actionType: ModerationActionType;
    reason: string;
    suspendDays?: number;
  }
): Promise<AdminUserSummaryDto> {
  const data = await apiFetch<unknown>(`/api/v1/admin/users/${userId}/status`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return adminUserSummarySchema.parse(data);
}

export async function fetchAdminReports(params: {
  status?: ReportStatus | "";
  page?: number;
  size?: number;
}): Promise<AdminReportPageDto> {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", reportStatusSchema.parse(params.status));
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.size !== undefined) sp.set("size", String(params.size));
  const data = await apiFetch<unknown>(`/api/v1/admin/reports?${sp.toString()}`, {
    cache: "no-store",
  });
  return adminReportPageSchema.parse(data);
}

export async function reviewAdminReport(
  reportId: string,
  payload: {
    status: ReportStatus;
    actionType?: ModerationActionType;
    reason?: string;
    suspendDays?: number;
    targetUserId?: string;
  }
) {
  const data = await apiFetch<unknown>(
    `/api/v1/admin/reports/${reportId}/review`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return reportViewSchema.parse(data);
}

export async function fetchAdminInterests(): Promise<AdminInterestDto[]> {
  const data = await apiFetch<unknown>("/api/v1/admin/interests", {
    cache: "no-store",
  });
  return z.array(adminInterestSchema).parse(data);
}

export async function createAdminInterest(payload: {
  slug: string;
  name: string;
  category: string;
  icon?: string;
}): Promise<AdminInterestDto> {
  const data = await apiFetch<unknown>("/api/v1/admin/interests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return adminInterestSchema.parse(data);
}

export async function toggleAdminInterestActive(
  interestId: string,
  active: boolean
): Promise<AdminInterestDto> {
  const data = await apiFetch<unknown>(`/api/v1/admin/interests/${interestId}`, {
    method: "PATCH",
    body: JSON.stringify({ active }),
  });
  return adminInterestSchema.parse(data);
}

export async function fetchAuditLogs(
  page = 0,
  size = 20
): Promise<AuditLogPageDto> {
  const data = await apiFetch<unknown>(
    `/api/v1/admin/audit-logs?page=${page}&size=${size}`,
    { cache: "no-store" }
  );
  return auditLogPageSchema.parse(data);
}
