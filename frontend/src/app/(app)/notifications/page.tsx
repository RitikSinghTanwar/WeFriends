"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  MessageSquare,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError, resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationType,
  type NotificationViewDto,
} from "@/services/notifications";
import { useUiStore } from "@/store/ui-store";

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
      return Heart;
  }
}

function notificationTargetHref(item: NotificationViewDto): string {
  switch (item.type) {
    case "FRIEND_REQUEST":
      return "/friends";
    case "FRIEND_ACCEPTED":
      return item.actorId ? `/users/${item.actorId}` : "/friends";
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

  const notificationsQuery = useQuery({
    queryKey: ["notifications", page],
    queryFn: () => fetchNotifications(page, 20),
    enabled: isAuthenticated,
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

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-4">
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold text-[var(--foreground)]">
            Notifications
          </h1>
          {unreadCount > 0 && <Badge>{unreadCount} unread</Badge>}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Preferences
          </Link>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={unreadCount === 0 || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </Button>
        </div>
      </div>

      {notificationsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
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
      ) : (notificationsQuery.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="In-app notifications for friend requests, acceptances, messages, likes, and comments will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notificationsQuery.data?.items.map((item) => {
            const Icon = notificationIcon(item.type);
            const avatarSrc = resolveBackendMediaUrl(item.actorAvatarUrl);
            return (
              <Card
                key={item.id}
                className={cn(
                  "flex items-center justify-between gap-3 p-4 transition hover:border-violet-300",
                  !item.read && "border-violet-300 bg-violet-50/40"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!item.read) {
                      markReadMutation.mutate(item.id);
                    }
                    router.push(notificationTargetHref(item));
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <div className="relative shrink-0">
                    {avatarSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarSrc}
                        alt={item.actorDisplayName}
                        className="h-11 w-11 rounded-full object-cover ring-2 ring-white"
                      />
                    ) : (
                      <Avatar
                        name={item.actorDisplayName}
                        className="h-11 w-11"
                      />
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-xs">
                      <Icon className="h-3 w-3 text-[var(--primary)]" />
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                      {item.actorDisplayName} ·{" "}
                      <span className="font-medium text-slate-700">
                        {item.title}
                      </span>
                    </p>
                    {item.body && (
                      <p className="truncate text-xs text-[var(--muted-foreground)]">
                        {item.body}
                      </p>
                    )}
                    <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </button>

                {!item.read && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => markReadMutation.mutate(item.id)}
                  >
                    Mark read
                  </Button>
                )}
              </Card>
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
