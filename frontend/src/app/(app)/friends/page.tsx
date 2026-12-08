"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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
  UserPlus,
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
import { ApiError, userProfileHref } from "@/lib/api-client";
import { useGsapReveal } from "@/lib/gsap-animations";
import { cn } from "@/lib/utils";
import { fetchPeopleDirectory } from "@/services/discovery";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  fetchFriends,
  fetchReceivedFriendRequests,
  fetchSentFriendRequests,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
  type FriendSummaryDto,
} from "@/services/friendship";
import { startOrGetConversation } from "@/services/chat";
import { useUiStore } from "@/store/ui-store";

type FriendsTab = "friends" | "discover" | "received" | "sent";

function FriendsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const { data: currentUser, isLoading: authLoading } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [tabOverride, setTabOverride] = useState<FriendsTab | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [peopleQuery, setPeopleQuery] = useState("");
  const [debouncedPeopleQuery, setDebouncedPeopleQuery] = useState("");
  const [confirmUnfriend, setConfirmUnfriend] = useState<FriendSummaryDto | null>(null);

  const activeTab: FriendsTab =
    tabOverride ??
    (searchParams.get("tab") === "discover" ? "discover" : "friends");
  const setActiveTab = (tab: FriendsTab) => setTabOverride(tab);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedPeopleQuery(peopleQuery.trim()), 220);
    return () => clearTimeout(t);
  }, [peopleQuery]);

  useGsapReveal(containerRef, [activeTab, isAuthenticated]);

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: fetchFriends,
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 5000),
    retry: false,
  });

  const receivedQuery = useQuery({
    queryKey: ["friend-requests-received"],
    queryFn: fetchReceivedFriendRequests,
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 5000),
    retry: false,
  });

  const sentQuery = useQuery({
    queryKey: ["friend-requests-sent"],
    queryFn: fetchSentFriendRequests,
    enabled: isAuthenticated,
    refetchInterval: () => (useUiStore.getState().stompConnected ? false : 5000),
    retry: false,
  });

  const peopleDirectoryQuery = useQuery({
    queryKey: ["people-directory", debouncedPeopleQuery],
    queryFn: () =>
      fetchPeopleDirectory({ query: debouncedPeopleQuery, size: 30 }),
    enabled: isAuthenticated && activeTab === "discover",
    retry: false,
  });

  const invalidateFriendshipQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["friends"] }),
      queryClient.invalidateQueries({ queryKey: ["friend-requests-received"] }),
      queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] }),
      queryClient.invalidateQueries({ queryKey: ["people-directory"] }),
      queryClient.invalidateQueries({ queryKey: ["relationship-status"] }),
      queryClient.invalidateQueries({ queryKey: ["public-profile"] }),
      queryClient.invalidateQueries({ queryKey: ["nearby-cards"] }),
    ]);
  };

  const sendRequestMutation = useMutation({
    mutationFn: (targetUserId: string) => sendFriendRequest(targetUserId),
    onSuccess: async (view) => {
      await invalidateFriendshipQueries();
      pushToast({
        title: `Request sent to ${view.displayName}`,
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send request",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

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

  const sentTargetIds = new Set(
    (sentQuery.data ?? []).map((item) => item.userId)
  );
  const receivedByUserId = new Map(
    (receivedQuery.data ?? []).map((item) => [item.userId, item.requestId])
  );

  return (
    <div ref={containerRef} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[var(--foreground)] sm:text-2xl">
          Friends
        </h1>

        <div className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xs sm:inline-flex sm:w-auto sm:rounded-full sm:gap-0">
          <button
            type="button"
            onClick={() => setActiveTab("friends")}
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3.5 sm:text-xs",
              activeTab === "friends"
                ? "bg-[var(--primary)] text-white"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            Friends ({friendsCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("discover")}
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3.5 sm:text-xs",
              activeTab === "discover"
                ? "bg-[var(--primary)] text-white"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <UserPlus className="h-3.5 w-3.5 shrink-0" />
            Find People
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("received")}
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3.5 sm:text-xs",
              activeTab === "received"
                ? "bg-[var(--primary)] text-white"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Inbox className="h-3.5 w-3.5 shrink-0" />
            Received ({receivedCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("sent")}
            className={cn(
              "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3.5 sm:text-xs",
              activeTab === "sent"
                ? "bg-[var(--primary)] text-white"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            <Send className="h-3.5 w-3.5 shrink-0" />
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
              className="rounded-full bg-[var(--surface)] pl-10"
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
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setActiveTab("discover")}
                    >
                      <UserPlus className="h-4 w-4" />
                      Find People & Demo Accounts
                    </Button>
                    <Link
                      href="/discover"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      Discover Map
                    </Link>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setPeopleQuery(searchQuery);
                      setActiveTab("discover");
                    }}
                  >
                    Search all Doodle people for &ldquo;{searchQuery}&rdquo;
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredFriends.map((friend) => (
                <Card
                  key={friend.userId}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      src={friend.avatarUrl}
                      name={friend.displayName}
                      gender={friend.gender}
                      className="h-12 w-12"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={userProfileHref(friend.userId)}
                        className="block truncate font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                      >
                        {friend.displayName}
                      </Link>
                      {(friend.areaLabel || friend.city) && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--muted-foreground)]">
                          <MapPin className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                          <span className="truncate">
                            {[friend.areaLabel, friend.city]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border)]/60 pt-2.5 sm:border-t-0 sm:pt-0">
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
                      href={userProfileHref(friend.userId)}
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
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "discover" && (
        <section className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <Input
              value={peopleQuery}
              onChange={(e) => setPeopleQuery(e.target.value)}
              placeholder="Search people by name, city, or email..."
              className="rounded-full bg-[var(--surface)] pl-10"
              aria-label="Search people on Doodle"
            />
          </div>

          {peopleDirectoryQuery.isLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
          ) : peopleDirectoryQuery.isError ? (
            <EmptyState
              icon={Users}
              badge="Error"
              title="Could not search people"
              description={
                peopleDirectoryQuery.error instanceof ApiError
                  ? peopleDirectoryQuery.error.message
                  : "Please try again."
              }
            />
          ) : (peopleDirectoryQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching accounts found"
              description="Try another name, city, or full email address."
            />
          ) : (
            <div data-gsap="stagger" className="grid gap-3 md:grid-cols-2">
              {peopleDirectoryQuery.data?.items.map((person) => {
                const hasSent = sentTargetIds.has(person.userId);
                const incomingReqId = receivedByUserId.get(person.userId);
                
                // Use gradient backgrounds like compatibility cards
                const gradients = [
                  "from-[#5B8DEF] to-[#4A7EDB]",
                  "from-[#8B7EF8] to-[#7569E6]",
                  "from-[#EC8C69] to-[#E67856]",
                  "from-[#5ECFB1] to-[#4EBF9F]",
                  "from-[#F67280] to-[#E85E6B]",
                ];
                const gradientIndex = person.userId.charCodeAt(0) % gradients.length;
                
                return (
                  <div
                    key={person.userId}
                    className={cn(
                      "relative overflow-hidden rounded-[28px] bg-gradient-to-br p-4 shadow-lg transition-all duration-300",
                      "hover:shadow-xl hover:scale-[1.01] active:scale-[0.99]",
                      gradients[gradientIndex]
                    )}
                  >
                    <div className="relative z-10 flex flex-col gap-2.5">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Avatar with white border */}
                          <div className="relative shrink-0">
                            <div className="p-1 bg-white rounded-full">
                              <Avatar
                                src={person.avatarUrl}
                                name={person.displayName}
                                gender={person.gender}
                                className="h-12 w-12 text-sm"
                              />
                            </div>
                          </div>
                          
                          <div className="min-w-0 flex-1">
                            {/* Name with age badge */}
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-white leading-tight">
                                {person.displayName}
                              </h3>
                              {person.age && (
                                <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-bold text-white bg-white/20 rounded backdrop-blur-sm">
                                  {person.age}
                                </span>
                              )}
                            </div>
                            {/* Subtitle */}
                            <p className="text-[11px] text-white/85 truncate mt-0.5">
                              {[person.areaLabel, person.city].filter(Boolean).join(", ") || "Location not set"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Bio */}
                      {person.bio && (
                        <p className="text-[13px] leading-relaxed text-white/95 line-clamp-2 pr-2 -mt-0.5">
                          {person.bio}
                        </p>
                      )}

                      {/* Bottom section with actions */}
                      <div className="flex items-center justify-between gap-3 mt-0">
                        {/* Interest icons placeholder or shared interests */}
                        <div className="flex items-center gap-1.5">
                          {person.sharedInterests.slice(0, 3).map((interest, idx) => {
                            const iconBgColors = ["bg-[#FDB755]", "bg-[#8B7EF8]", "bg-[#5B8DEF]"];
                            const emojis: Record<string, string> = {
                              "movies": "🎬", "food": "🍕", "coffee": "☕",
                              "books": "📚", "fitness": "💪", "music": "🎵",
                              "travel": "✈️", "photography": "📷", "gaming": "🎮",
                              "art": "🎨", "tech": "💻", "technology": "💻",
                            };
                            const emoji = Object.keys(emojis).find(k => 
                              interest.toLowerCase().includes(k)
                            ) ? emojis[Object.keys(emojis).find(k => interest.toLowerCase().includes(k))!] : "⭐";
                            
                            return (
                              <div
                                key={idx}
                                className={cn(
                                  "flex h-9 w-9 items-center justify-center rounded-lg",
                                  iconBgColors[idx % iconBgColors.length]
                                )}
                              >
                                <span className="text-lg">{emoji}</span>
                              </div>
                            );
                          })}
                        </div>

                        {/* Action buttons */}
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Link
                            href={userProfileHref(person.userId)}
                            className="inline-flex h-8 items-center justify-center rounded-lg bg-white/25 backdrop-blur-sm px-3 text-xs font-medium text-white hover:bg-white/35 transition"
                          >
                            View
                          </Link>
                          {person.isFriend ? (
                            <button
                              type="button"
                              disabled={messageMutation.isPending}
                              onClick={() => messageMutation.mutate(person.userId)}
                              className="inline-flex h-8 items-center justify-center rounded-lg bg-white text-[var(--primary)] px-3 text-xs font-bold hover:bg-white/90 transition disabled:opacity-50"
                            >
                              <MessageCircle className="h-3.5 w-3.5 mr-1" />
                              Message
                            </button>
                          ) : incomingReqId ? (
                            <button
                              type="button"
                              disabled={acceptMutation.isPending}
                              onClick={() => acceptMutation.mutate(incomingReqId)}
                              className="inline-flex h-8 items-center justify-center rounded-lg bg-emerald-500 text-white px-3 text-xs font-bold hover:bg-emerald-600 transition disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5 mr-1" />
                              Accept
                            </button>
                          ) : hasSent ? (
                            <span className="inline-flex h-8 items-center justify-center rounded-lg bg-white/25 backdrop-blur-sm px-3 text-xs font-medium text-white">
                              <Clock className="h-3 w-3 mr-1" />
                              Requested
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={sendRequestMutation.isPending}
                              onClick={() => sendRequestMutation.mutate(person.userId)}
                              className="inline-flex h-8 items-center justify-center rounded-lg bg-white text-[var(--primary)] px-3 text-xs font-bold hover:bg-white/90 transition disabled:opacity-50"
                            >
                              <UserPlus className="h-3.5 w-3.5 mr-1" />
                              Add Friend
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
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
                const busy =
                  acceptMutation.isPending || rejectMutation.isPending;
                return (
                  <Card
                    key={req.requestId}
                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar
                        src={req.avatarUrl}
                        name={req.displayName}
                        gender={req.gender}
                        className="h-12 w-12"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={userProfileHref(req.userId)}
                          className="block truncate font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                        >
                          {req.displayName}
                        </Link>
                        {req.city && (
                          <p className="truncate text-xs text-[var(--muted-foreground)]">
                            {req.city}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border)]/60 pt-2.5 sm:border-t-0 sm:pt-0">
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
              {sentQuery.data?.map((req) => (
                <Card
                  key={req.requestId}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      src={req.avatarUrl}
                      name={req.displayName}
                      gender={req.gender}
                      className="h-12 w-12"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={userProfileHref(req.userId)}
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
                          <span className="truncate text-xs text-[var(--muted-foreground)]">
                            {req.city}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end border-t border-[var(--border)]/60 pt-2.5 sm:border-t-0 sm:pt-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(req.requestId)}
                    >
                      Cancel Request
                    </Button>
                  </div>
                </Card>
              ))}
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

export default function FriendsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <FriendsContent />
    </Suspense>
  );
}
