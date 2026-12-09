"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ClipboardList,
  Lock,
  Plus,
  Search,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  createAdminInterest,
  fetchAdminInterests,
  fetchAdminReports,
  fetchAdminStats,
  fetchAuditLogs,
  reviewAdminReport,
  searchAdminUsers,
  toggleAdminInterestActive,
  updateAdminUserStatus,
  type AdminUserSummaryDto,
  type ModerationActionType,
} from "@/services/admin";
import type { ReportStatus, ReportViewDto } from "@/services/safety";
import { useUiStore } from "@/store/ui-store";

type AdminTab = "reports" | "users" | "interests" | "audit";

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const { data: currentUser, isLoading: authLoading } = useCurrentUser();

  const isStaff = Boolean(
    currentUser?.roles?.some(
      (r) => r === "ROLE_ADMIN" || r === "ROLE_MODERATOR"
    )
  );

  const [activeTab, setActiveTab] = useState<AdminTab>("reports");
  const [reportFilter, setReportFilter] = useState<ReportStatus | "">("OPEN");
  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [selectedUserAction, setSelectedUserAction] = useState<{
    user: AdminUserSummaryDto;
    action: ModerationActionType;
  } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [reviewingReport, setReviewingReport] = useState<ReportViewDto | null>(
    null
  );
  const [reviewStatus, setReviewStatus] = useState<ReportStatus>("RESOLVED");
  const [reviewAction, setReviewAction] = useState<ModerationActionType | "">(
    ""
  );
  const [reviewReason, setReviewReason] = useState("");

  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");

  const statsQuery = useQuery({
    queryKey: ["admin-stats"],
    queryFn: fetchAdminStats,
    enabled: isStaff,
    retry: false,
  });

  const reportsQuery = useQuery({
    queryKey: ["admin-reports", reportFilter],
    queryFn: () => fetchAdminReports({ status: reportFilter, page: 0, size: 30 }),
    enabled: isStaff && activeTab === "reports",
    retry: false,
  });

  const usersQuery = useQuery({
    queryKey: ["admin-users", userSearch, userStatusFilter],
    queryFn: () =>
      searchAdminUsers({
        query: userSearch,
        status: userStatusFilter || undefined,
        page: 0,
        size: 30,
      }),
    enabled: isStaff && activeTab === "users",
    retry: false,
  });

  const interestsQuery = useQuery({
    queryKey: ["admin-interests"],
    queryFn: fetchAdminInterests,
    enabled: isStaff && activeTab === "interests",
    retry: false,
  });

  const auditQuery = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: () => fetchAuditLogs(0, 30),
    enabled: isStaff && activeTab === "audit",
    retry: false,
  });

  const invalidateAdmin = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-interests"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] }),
      queryClient.invalidateQueries({ queryKey: ["interests-catalog"] }),
    ]);
  };

  const userStatusMutation = useMutation({
    mutationFn: () => {
      if (!selectedUserAction) throw new Error("No user selected");
      return updateAdminUserStatus(selectedUserAction.user.id, {
        actionType: selectedUserAction.action,
        reason: actionReason.trim(),
        suspendDays:
          selectedUserAction.action === "SUSPEND" ? 7 : undefined,
      });
    },
    onSuccess: async () => {
      setSelectedUserAction(null);
      setActionReason("");
      await invalidateAdmin();
      pushToast({ title: "User moderation action recorded" });
    },
    onError: (err) => {
      pushToast({
        title: "Moderation action failed",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const reviewReportMutation = useMutation({
    mutationFn: () => {
      if (!reviewingReport) throw new Error("No report selected");
      return reviewAdminReport(reviewingReport.id, {
        status: reviewStatus,
        actionType: reviewAction || undefined,
        reason: reviewReason.trim() || undefined,
      });
    },
    onSuccess: async () => {
      setReviewingReport(null);
      setReviewAction("");
      setReviewReason("");
      await invalidateAdmin();
      pushToast({ title: "Report updated" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not review report",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const createInterestMutation = useMutation({
    mutationFn: () =>
      createAdminInterest({
        slug: newSlug,
        name: newName,
        category: newCategory,
      }),
    onSuccess: async () => {
      setNewSlug("");
      setNewName("");
      setNewCategory("");
      await invalidateAdmin();
      pushToast({ title: "Interest added to catalog" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not create interest",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const toggleInterestMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      toggleAdminInterestActive(id, active),
    onSuccess: async () => {
      await invalidateAdmin();
      pushToast({ title: "Interest status updated", variant: "info" });
    },
  });

  if (authLoading) {
    return <Skeleton className="h-64" />;
  }

  if (!isStaff) {
    return (
      <EmptyState
        icon={Lock}
        badge="RBAC Protected"
        title="Administrator or Moderator access required"
        description="Standard accounts cannot access moderation queues, user status controls, or audit logs."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">
            Admin & Moderation
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Triage reports, manage user safety states, curate interests, and inspect audit logs.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xs">
          {(
            [
              { id: "reports", label: "Reports", icon: Shield },
              { id: "users", label: "Users", icon: Users },
              { id: "interests", label: "Interests", icon: Sparkles },
              { id: "audit", label: "Audit Logs", icon: ClipboardList },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition",
                  activeTab === tab.id
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stats */}
      {statsQuery.data && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Users", value: statsQuery.data.totalUsers },
            { label: "Active", value: statsQuery.data.activeUsers },
            { label: "Suspended", value: statsQuery.data.suspendedUsers },
            { label: "Banned", value: statsQuery.data.bannedUsers },
            { label: "Open Reports", value: statsQuery.data.openReports },
            { label: "In Review", value: statsQuery.data.underReviewReports },
          ].map((stat) => (
            <Card key={stat.label} className="p-3.5">
              <p className="text-[11px] font-medium text-[var(--muted-foreground)]">
                {stat.label}
              </p>
              <p className="mt-1 text-xl font-bold text-[var(--foreground)]">
                {stat.value}
              </p>
            </Card>
          ))}
        </div>
      )}

      {activeTab === "reports" && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value as ReportStatus | "")}
              className="h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
            >
              <option value="">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
            </select>
          </div>

          {reportsQuery.isLoading ? (
            <Skeleton className="h-36" />
          ) : (reportsQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={Shield}
              title="No reports in this queue"
              description="Submitted user, post, comment, and message reports appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {reportsQuery.data?.items.map((rep) => (
                <Card
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge>{rep.targetType}</Badge>
                      <Badge variant="outline">{rep.status}</Badge>
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        {rep.reason}
                      </span>
                    </div>
                    {rep.details && (
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {rep.details}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Target: {rep.targetId} · {new Date(rep.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setReviewingReport(rep);
                      setReviewStatus("RESOLVED");
                      setReviewAction("");
                      setReviewReason("");
                    }}
                  >
                    Triage
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "users" && (
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, or city..."
                className="h-10 rounded-full bg-[var(--surface)] pl-10 text-xs"
              />
            </div>
            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="h-10 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="BANNED">Banned</option>
              <option value="DEACTIVATED">Deactivated</option>
            </select>
          </div>

          {usersQuery.isLoading ? (
            <Skeleton className="h-36" />
          ) : (
            <div className="space-y-2.5">
              {usersQuery.data?.items.map((u) => (
                <Card
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--foreground)]">
                        {u.fullName}
                      </span>
                      <Badge variant={u.status === "ACTIVE" ? "success" : "warning"}>
                        {u.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {u.email}
                      {u.city ? ` · ${u.city}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {u.status === "ACTIVE" ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setSelectedUserAction({ user: u, action: "SUSPEND" })
                          }
                        >
                          Suspend
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() =>
                            setSelectedUserAction({ user: u, action: "BAN" })
                          }
                        >
                          Ban
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setSelectedUserAction({ user: u, action: "RESTORE" })
                        }
                      >
                        Restore
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "interests" && (
        <section className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Interest Category</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-4">
              <Input
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="Slug (e.g. cycling)"
              />
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name (e.g. Cycling)"
              />
              <Input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category (e.g. Fitness)"
              />
              <Button
                type="button"
                disabled={
                  !newSlug.trim() ||
                  !newName.trim() ||
                  !newCategory.trim() ||
                  createInterestMutation.isPending
                }
                onClick={() => createInterestMutation.mutate()}
              >
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </CardContent>
          </Card>

          {interestsQuery.isLoading ? (
            <Skeleton className="h-32" />
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {interestsQuery.data?.map((interest) => (
                <Card
                  key={interest.id}
                  className="flex items-center justify-between p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {interest.name}
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {interest.category} · {interest.slug}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant={interest.active ? "secondary" : "outline"}
                    size="sm"
                    disabled={toggleInterestMutation.isPending}
                    onClick={() =>
                      toggleInterestMutation.mutate({
                        id: interest.id,
                        active: !interest.active,
                      })
                    }
                  >
                    {interest.active ? "Active" : "Inactive"}
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "audit" && (
        <section className="space-y-2.5">
          {auditQuery.isLoading ? (
            <Skeleton className="h-36" />
          ) : (auditQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No audit log entries yet"
              description="Administrative and moderation actions are logged here."
            />
          ) : (
            auditQuery.data?.items.map((log) => (
              <Card key={log.id} className="space-y-1 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge>{log.action}</Badge>
                    {log.actorRole && (
                      <Badge variant="outline">{log.actorRole}</Badge>
                    )}
                  </div>
                  <span className="text-[var(--muted-foreground)]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-[var(--muted-foreground)]">
                  Entity: {log.entityType ?? "N/A"} ({log.entityId ?? "N/A"})
                </p>
              </Card>
            ))
          )}
        </section>
      )}

      <Modal
        open={Boolean(selectedUserAction)}
        onClose={() => setSelectedUserAction(null)}
        title={
          selectedUserAction
            ? `${selectedUserAction.action} ${selectedUserAction.user.fullName}?`
            : ""
        }
      >
        <div className="space-y-4">
          <Input
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
            placeholder="Required moderation reason..."
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedUserAction(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={
                selectedUserAction?.action === "RESTORE"
                  ? "primary"
                  : "destructive"
              }
              size="sm"
              disabled={!actionReason.trim() || userStatusMutation.isPending}
              onClick={() => userStatusMutation.mutate()}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(reviewingReport)}
        onClose={() => setReviewingReport(null)}
        title="Triage Report"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium">New Report Status</label>
            <select
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value as ReportStatus)}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--foreground)]"
            >
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium">
              Enforcement Action (optional)
            </label>
            <select
              value={reviewAction}
              onChange={(e) =>
                setReviewAction(e.target.value as ModerationActionType | "")
              }
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--foreground)]"
            >
              <option value="">None (status change only)</option>
              <option value="REMOVE_CONTENT">Remove Reported Content</option>
              <option value="WARN">Warn User</option>
              <option value="SUSPEND">Suspend User (7d)</option>
              <option value="BAN">Ban User</option>
            </select>
          </div>

          {reviewAction && (
            <Input
              value={reviewReason}
              onChange={(e) => setReviewReason(e.target.value)}
              placeholder="Moderation action reason..."
            />
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setReviewingReport(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                (Boolean(reviewAction) && !reviewReason.trim()) ||
                reviewReportMutation.isPending
              }
              onClick={() => reviewReportMutation.mutate()}
            >
              Save Review
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
