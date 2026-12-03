"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Inbox,
  MapPin,
  MessageCircle,
  Search,
  Send,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError, resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  fetchFriends,
  fetchReceivedFriendRequests,
  fetchSentFriendRequests,
  rejectFriendRequest,
  removeFriend,
  type FriendSummaryDto,
} from "@/services/friendship";
import { startOrGetConversation } from "@/services/chat";
import { useUiStore } from "@/store/ui-store";

type FriendsTab = "friends" | "received" | "sent";

export default function FriendsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const { data: currentUser, isLoading: authLoading } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);

  const [activeTab, setActiveTab] = useState<FriendsTab>("friends");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmUnfriend, setConfirmUnfriend] = useState<FriendSummaryDto | null>(null);

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: fetchFriends,
    enabled: isAuthenticated,
    retry: false,
  });

  const receivedQuery = useQuery({
    queryKey: ["friend-requests-received"],
    queryFn: fetchReceivedFriendRequests,
    enabled: isAuthenticated,
    retry: false,
  });

  const sentQuery = useQuery({
    queryKey: ["friend-requests-sent"],
    queryFn: fetchSentFriendRequests,
    enabled: isAuthenticated,
    retry: false,
  });

  const invalidateFriendshipQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["friends"] }),
      queryClient.invalidateQueries({ queryKey: ["friend-requests-received"] }),
      queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] }),
      queryClient.invalidateQueries({ queryKey: ["relationship-status"] }),
      queryClient.invalidateQueries({ queryKey: ["public-profile"] }),
      queryClient.invalidateQueries({ queryKey: ["nearby-cards"] }),
    ]);
  };

  const acceptMutation = useMutation({
    mutationFn: acceptFriendRequest,
    onSuccess: async (view) => {
      await invalidateFriendshipQueries();
      pushToast({
        title: `Connected with ${view.displayName}`,
        description: "Friend request accepted.",
        variant: "default",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not accept request",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: rejectFriendRequest,
    onSuccess: async () => {
      await invalidateFriendshipQueries();
      pushToast({
        title: "Request declined",
        variant: "info",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not decline request",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelFriendRequest,
    onSuccess: async () => {
      await invalidateFriendshipQueries();
      pushToast({
        title: "Request cancelled",
        variant: "info",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not cancel request",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const unfriendMutation = useMutation({
    mutationFn: removeFriend,
    onSuccess: async () => {
      setConfirmUnfriend(null);
      await invalidateFriendshipQueries();
      pushToast({
        title: "Friend removed",
        variant: "info",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not remove friend",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const messageMutation = useMutation({
    mutationFn: startOrGetConversation,
    onSuccess: (conv) => {
      router.push(`/chats?conversationId=${conv.id}`);
    },
    onError: (err) => {
      pushToast({
        title: "Cannot start chat",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const filteredFriends = useMemo(() => {
    const friends = friendsQuery.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        (f.city?.toLowerCase().includes(q) ?? false) ||
        (f.areaLabel?.toLowerCase().includes(q) ?? false)
    );
  }, [friendsQuery.data, searchQuery]);

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-[var(--foreground)]">Friends</h1>
        <EmptyState
          icon={Users}
          title="Sign in to view friends"
          action={
            <Link href="/login" className={buttonVariants({ variant: "primary" })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  const friendsCount = friendsQuery.data?.length ?? 0;
  const receivedCount = receivedQuery.data?.length ?? 0;
  const sentCount = sentQuery.data?.length ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[var(--foreground)] sm:text-2xl">
          Friends
        </h1>

        <div className="inline-flex rounded-full border border-[var(--border)] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("friends")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition",
              activeTab === "friends"
                ? "bg-[var(--primary)] text-white"
                : "text-slate-600 hover:text-[var(--foreground)]"
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Friends ({friendsCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("received")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition",
              activeTab === "received"
                ? "bg-[var(--primary)] text-white"
                : "text-slate-600 hover:text-[var(--foreground)]"
            )}
          >
            <Inbox className="h-3.5 w-3.5" />
            Received ({receivedCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sent")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition",
              activeTab === "sent"
                ? "bg-[var(--primary)] text-white"
                : "text-slate-600 hover:text-[var(--foreground)]"
            )}
          >
            <Send className="h-3.5 w-3.5" />
            Sent ({sentCount})
          </button>
        </div>
      </div>

      {activeTab === "friends" && (
        <section className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search friends by name or city..."
              className="rounded-full bg-white pl-10"
              aria-label="Search friends"
            />
          </div>

          {friendsQuery.isLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : friendsQuery.isError ? (
            <EmptyState
              icon={Users}
              badge="Error"
              title="Could not load friends"
              description={
                friendsQuery.error instanceof ApiError
                  ? friendsQuery.error.message
                  : "Please try again."
              }
              action={
                <Button type="button" onClick={() => void friendsQuery.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : filteredFriends.length === 0 ? (
            <EmptyState
              icon={Users}
              title={searchQuery ? "No matching friends" : "No friends yet"}
              description={
                searchQuery
                  ? "Try clearing your search filter."
                  : "Explore nearby people in Discover to send your first friend request."
              }
              action={
                !searchQuery ? (
                  <Link
                    href="/discover"
                    className={buttonVariants({ variant: "primary" })}
                  >
                    Discover Nearby People
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredFriends.map((friend) => {
                const avatarSrc = resolveBackendMediaUrl(friend.avatarUrl);
                return (
                  <Card
                    key={friend.userId}
                    className="flex items-center justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {avatarSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarSrc}
                          alt={friend.displayName}
                          className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white"
                        />
                      ) : (
                        <Avatar name={friend.displayName} className="h-12 w-12" />
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/users/${friend.userId}`}
                          className="block truncate font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                        >
                          {friend.displayName}
                        </Link>
                        {(friend.areaLabel || friend.city) && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--muted-foreground)]">
                            <MapPin className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                            {[friend.areaLabel, friend.city]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-label={`Message ${friend.displayName}`}
                        disabled={messageMutation.isPending}
                        onClick={() => messageMutation.mutate(friend.userId)}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </Button>
                      <Link
                        href={`/users/${friend.userId}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        View
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${friend.displayName}`}
                        onClick={() => setConfirmUnfriend(friend)}
                      >
                        <UserMinus className="h-4 w-4 text-rose-600" />
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === "received" && (
        <section className="space-y-3">
          {receivedQuery.isLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : receivedQuery.isError ? (
            <EmptyState
              icon={Inbox}
              badge="Error"
              title="Could not load received requests"
              description={
                receivedQuery.error instanceof ApiError
                  ? receivedQuery.error.message
                  : "Please try again."
              }
            />
          ) : (receivedQuery.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No pending incoming requests"
              description="When someone nearby sends you a friend request, it will appear here."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {receivedQuery.data?.map((req) => {
                const avatarSrc = resolveBackendMediaUrl(req.avatarUrl);
                const busy =
                  acceptMutation.isPending || rejectMutation.isPending;
                return (
                  <Card
                    key={req.requestId}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {avatarSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarSrc}
                          alt={req.displayName}
                          className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white"
                        />
                      ) : (
                        <Avatar name={req.displayName} className="h-12 w-12" />
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/users/${req.userId}`}
                          className="block truncate font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                        >
                          {req.displayName}
                        </Link>
                        {req.city && (
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {req.city}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => acceptMutation.mutate(req.requestId)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => rejectMutation.mutate(req.requestId)}
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === "sent" && (
        <section className="space-y-3">
          {sentQuery.isLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : sentQuery.isError ? (
            <EmptyState
              icon={Send}
              badge="Error"
              title="Could not load sent requests"
              description={
                sentQuery.error instanceof ApiError
                  ? sentQuery.error.message
                  : "Please try again."
              }
            />
          ) : (sentQuery.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Send}
              title="No pending sent requests"
              description="Requests you send to people nearby will stay here until accepted."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {sentQuery.data?.map((req) => {
                const avatarSrc = resolveBackendMediaUrl(req.avatarUrl);
                return (
                  <Card
                    key={req.requestId}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {avatarSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarSrc}
                          alt={req.displayName}
                          className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white"
                        />
                      ) : (
                        <Avatar name={req.displayName} className="h-12 w-12" />
                      )}
                      <div className="min-w-0">
                        <Link
                          href={`/users/${req.userId}`}
                          className="block truncate font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                        >
                          {req.displayName}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2">
                          <Badge variant="neutral" className="px-2 py-0.5 text-[11px]">
                            <Clock className="h-3 w-3" />
                            Pending
                          </Badge>
                          {req.city && (
                            <span className="text-xs text-[var(--muted-foreground)]">
                              {req.city}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(req.requestId)}
                    >
                      Cancel Request
                    </Button>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      <Modal
        open={Boolean(confirmUnfriend)}
        onClose={() => setConfirmUnfriend(null)}
        title="Remove friend?"
        description={
          confirmUnfriend
            ? `Remove ${confirmUnfriend.displayName} from your friends list? You can send a new request later.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmUnfriend(null)}
          >
            Keep Friend
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={unfriendMutation.isPending}
            onClick={() => {
              if (confirmUnfriend) {
                unfriendMutation.mutate(confirmUnfriend.userId);
              }
            }}
          >
            Remove
          </Button>
        </div>
      </Modal>
    </div>
  );
}
