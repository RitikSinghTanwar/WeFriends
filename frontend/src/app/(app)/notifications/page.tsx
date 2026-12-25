"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Brush,
  Heart,
  MessageCircle,
  MessageSquare,
  Sparkles,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { DoodleLoader } from "@/components/ui/doodle-loader";
import { EmptyState } from "@/components/ui/empty-state";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationType,
  type NotificationViewDto,
} from "@/services/notifications";
import { useUiStore } from "@/store/ui-store";

type NotificationCategory = "all" | "comments" | "reactions" | "messages" | "requests";

const FILTER_TABS: ReadonlyArray<{ id: NotificationCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "comments", label: "Comments" },
  { id: "reactions", label: "Reactions" },
  { id: "messages", label: "Messages" },
  { id: "requests", label: "Requests" },
];

function notificationMatchesCategory(
  type: NotificationType,
  category: NotificationCategory
): boolean {
  if (category === "all") return true;
  if (category === "comments") return type === "POST_COMMENT";
  if (category === "reactions") {
    return type === "POST_LIKE" || type === "PROFILE_LIKE" || type === "AVATAR_MAKEOVER";
  }
  if (category === "messages") {
    return type === "DIRECT_MESSAGE" || type === "MYSTERY_SKETCH_REVEAL";
  }
  return type === "FRIEND_REQUEST" || type === "FRIEND_ACCEPTED";
}

function notificationIcon(type: NotificationType) {
  switch (type) {
    case "FRIEND_REQUEST":
      return UserPlus;
    case "FRIEND_ACCEPTED":
      return UserCheck;
    case "DIRECT_MESSAGE":
      return MessageCircle;
    case "POST_COMMENT":
      return MessageSquare;
    case "POST_LIKE":
    case "PROFILE_LIKE":
      return Heart;
    case "AVATAR_MAKEOVER":
      return Brush;
    case "MYSTERY_SKETCH_REVEAL":
      return Sparkles;
  }
}

function notificationTargetHref(item: NotificationViewDto): string {
  switch (item.type) {
    case "FRIEND_REQUEST":
      return "/friends";
    case "FRIEND_ACCEPTED":
      return item.actorId ? userProfileHref(item.actorId) : "/friends";
    case "PROFILE_LIKE":
      return item.actorId ? userProfileHref(item.actorId) : "/discover";
    case "AVATAR_MAKEOVER":
      return "/profile?makeovers=1";
    case "MYSTERY_SKETCH_REVEAL":
      return item.referenceId
        ? `/chats?conversationId=${item.referenceId}`
        : "/discover";
    case "DIRECT_MESSAGE":
      return item.referenceId
        ? `/chats?conversationId=${item.referenceId}`
        : "/chats";
    case "POST_COMMENT":
    case "POST_LIKE":
      return "/feed";
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const { data: currentUser, isLoading: authLoading } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);
  const [page, setPage] = useState(0);
  const [category, setCategory] = useState<NotificationCategory>("all");

  const notificationsQuery = useQuery({
    queryKey: ["notifications", page],
    queryFn: () => fetchNotifications(page, 20),
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 4000),
    retry: false,
  });

  const invalidateNotifications = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      queryClient.invalidateQueries({ queryKey: ["notifications-unread-count"] }),
    ]);
  };

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: async () => {
      await invalidateNotifications();
    },
  });

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await invalidateNotifications();
      pushToast({ title: "All notifications marked as read", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not mark all as read",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const filteredItems = useMemo(() => {
    const items = notificationsQuery.data?.items ?? [];
    return items.filter((item) => notificationMatchesCategory(item.type, category));
  }, [notificationsQuery.data?.items, category]);

  if (authLoading) {
    return <DoodleLoader label="Loading notifications..." />;
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold text-[var(--foreground)]">
          Notifications
        </h1>
        <EmptyState
          icon={Bell}
          badge="Sign In Required"
          title="Stay updated in real time"
          description="Sign in to receive notifications for friend requests, messages, comments, and likes."
          action={
            <Link href="/login" className={buttonVariants({ variant: "primary" })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)]">
            Notifications
          </h1>
          {unreadCount > 0 && (
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--primary)] px-2 text-xs font-bold text-[var(--primary-foreground)]">
              {unreadCount}
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={unreadCount === 0 || markAllMutation.isPending}
          onClick={() => markAllMutation.mutate()}
        >
          Mark all read
        </Button>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {FILTER_TABS.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition active:scale-95",
                active
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "bg-[var(--surface-muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {notificationsQuery.isLoading ? (
        <DoodleLoader compact label="Loading notifications..." />
      ) : notificationsQuery.isError ? (
        <EmptyState
          icon={Bell}
          badge="Error"
          title="Could not load notifications"
          description={
            notificationsQuery.error instanceof ApiError
              ? notificationsQuery.error.message
              : "Please try again."
          }
          action={
            <Button
              type="button"
              onClick={() => void notificationsQuery.refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={
            category === "all"
              ? "No notifications yet"
              : `No ${category} notifications`
          }
          description="In-app notifications for friend requests, messages, comments, and likes will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const Icon = notificationIcon(item.type);
            return (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col gap-2 rounded-2xl border p-3.5 transition sm:p-4",
                  !item.read
                    ? "border-[var(--border)] bg-[var(--surface-muted)]/75"
                    : "border-[var(--border)]/80 bg-[var(--surface-muted)]/35 hover:bg-[var(--surface-muted)]/60"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read) {
                        markReadMutation.mutate(item.id);
                      }
                      router.push(notificationTargetHref(item));
                    }}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={item.actorAvatarUrl}
                        name={item.actorDisplayName}
                        className="h-11 w-11"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] shadow-xs">
                        <Icon className="h-3 w-3 text-[var(--foreground)]" />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--foreground)]">
                        {item.actorDisplayName}{" "}
                        <span className="font-normal text-[var(--muted-foreground)]">
                          • {item.title}
                        </span>
                      </p>
                      {item.body && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-[var(--muted-foreground)]">
                          {item.body}
                        </p>
                      )}
                    </div>
                  </button>

                  {!item.read && (
                    <span
                      aria-label="Unread"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--foreground)]"
                    />
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pl-14">
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => markReadMutation.mutate(item.id)}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </Button>
            <span className="text-xs text-[var(--muted-foreground)]">
              Page {page + 1}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!notificationsQuery.data?.hasNext}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
