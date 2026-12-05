"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Flag,
  Lock,
  MapPin,
  MessageCircle,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ReportModal } from "@/components/safety/report-modal";
import { Avatar } from "@/components/ui/avatar";
import { PostCard } from "@/components/feed/post-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, userProfileHref } from "@/lib/api-client";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  fetchMutualFriends,
  fetchRelationshipStatus,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "@/services/friendship";
import { fetchUserPosts } from "@/services/feed";
import { startOrGetConversation } from "@/services/chat";
import { fetchPublicProfile } from "@/services/profile";
import { blockUser } from "@/services/safety";
import { useUiStore } from "@/store/ui-store";

export function UserProfileClient() {
  const params = useParams<{ id?: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryId = searchParams.get("id")?.trim() || "";
  const paramId = params?.id && params.id !== "demo" ? params.id : "";
  const userId = queryId || paramId;
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [confirmUnfriendOpen, setConfirmUnfriendOpen] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const {
    data: profile,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["public-profile", userId],
    queryFn: () => fetchPublicProfile(userId),
    enabled: Boolean(userId),
    retry: false,
  });

  const relationshipQuery = useQuery({
    queryKey: ["relationship-status", userId],
    queryFn: () => fetchRelationshipStatus(userId),
    enabled: Boolean(userId) && Boolean(profile),
    retry: false,
  });

  const mutualFriendsQuery = useQuery({
    queryKey: ["mutual-friends", userId],
    queryFn: () => fetchMutualFriends(userId),
    enabled:
      Boolean(userId) && Boolean(profile) && (profile?.mutualFriendsCount ?? 0) > 0,
    retry: false,
  });

  const userPostsQuery = useQuery({
    queryKey: ["user-posts", userId],
    queryFn: () => fetchUserPosts(userId, 0, 10),
    enabled: Boolean(userId) && Boolean(profile),
    retry: false,
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["relationship-status", userId] }),
      queryClient.invalidateQueries({ queryKey: ["public-profile", userId] }),
      queryClient.invalidateQueries({ queryKey: ["mutual-friends", userId] }),
      queryClient.invalidateQueries({ queryKey: ["friends"] }),
      queryClient.invalidateQueries({ queryKey: ["friend-requests-received"] }),
      queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] }),
      queryClient.invalidateQueries({ queryKey: ["nearby-cards"] }),
    ]);
  };

  const sendMutation = useMutation({
    mutationFn: () => sendFriendRequest(userId),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Friend request sent", variant: "default" });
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
    mutationFn: (requestId: string) => acceptFriendRequest(requestId),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Friend request accepted", variant: "default" });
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
    mutationFn: (requestId: string) => rejectFriendRequest(requestId),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Request declined", variant: "info" });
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
    mutationFn: (requestId: string) => cancelFriendRequest(requestId),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Friend request cancelled", variant: "info" });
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
    mutationFn: () => removeFriend(userId),
    onSuccess: async () => {
      setConfirmUnfriendOpen(false);
      await invalidateAll();
      pushToast({ title: "Removed from friends", variant: "info" });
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
    mutationFn: () => startOrGetConversation(userId),
    onSuccess: (conv) => {
      router.push(`/chats?conversationId=${conv.id}`);
    },
    onError: (err) => {
      pushToast({
        title: "Cannot message user",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const blockMutation = useMutation({
    mutationFn: () => blockUser(userId),
    onSuccess: async () => {
      setConfirmBlockOpen(false);
      await invalidateAll();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["blocked-users"] }),
        queryClient.invalidateQueries({ queryKey: ["social-feed"] }),
      ]);
      pushToast({ title: "User blocked", variant: "info" });
      router.push("/discover");
    },
    onError: (err) => {
      pushToast({
        title: "Could not block user",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  if (!userId) {
    return (
      <EmptyState
        icon={Users}
        title="No user selected"
        description="Choose a friend or nearby member to view their profile."
      />
    );
  }

  if (isLoading) {
    return <Skeleton className="h-64" />;
  }

  if (isError || !profile) {
    const status = error instanceof ApiError ? error.status : 0;
    return (
      <EmptyState
        icon={Lock}
        badge={status === 403 ? "Private Profile" : "Unavailable"}
        title={
          status === 403
            ? "This profile is restricted"
            : "Profile could not be loaded"
        }
        description={
          error instanceof ApiError
            ? error.message
            : "Sign in or check that this profile exists and permits viewing."
        }
      />
    );
  }

  const relStatus = relationshipQuery.data?.status ?? (profile.isFriend ? "FRIENDS" : "NONE");
  const pendingReqId = relationshipQuery.data?.pendingRequestId ?? null;
  const actionBusy =
    sendMutation.isPending ||
    acceptMutation.isPending ||
    rejectMutation.isPending ||
    cancelMutation.isPending ||
    unfriendMutation.isPending;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              gender={profile.gender}
              className="h-20 w-20 text-xl shadow-sm"
            />

            <div>
              <CardTitle className="text-2xl">
                {profile.displayName}
                {profile.age != null ? `, ${profile.age}` : ""}
              </CardTitle>
              {profile.gender && (
                <p className="mt-0.5 text-xs font-medium text-[var(--muted-foreground)]">
                  {profile.gender}
                </p>
              )}
              {(profile.areaLabel || profile.city) && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                  <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                  {[profile.areaLabel, profile.city].filter(Boolean).join(", ")}
                </p>
              )}
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                {profile.mutualFriendsCount} mutual friends
              </p>
            </div>
          </div>

          {relStatus !== "SELF" && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={actionBusy || messageMutation.isPending}
                onClick={() => messageMutation.mutate()}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Message
              </Button>
              {relStatus === "FRIENDS" && (
                <>
                  <Badge variant="success">
                    <UserCheck className="h-3.5 w-3.5" />
                    Friends
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => setConfirmUnfriendOpen(true)}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    Unfriend
                  </Button>
                </>
              )}

              {relStatus === "REQUEST_SENT" && pendingReqId && (
                <>
                  <Badge variant="neutral">
                    <Clock className="h-3.5 w-3.5" />
                    Request Sent
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => cancelMutation.mutate(pendingReqId)}
                  >
                    Cancel Request
                  </Button>
                </>
              )}

              {relStatus === "REQUEST_RECEIVED" && pendingReqId && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => acceptMutation.mutate(pendingReqId)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept Request
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={actionBusy}
                    onClick={() => rejectMutation.mutate(pendingReqId)}
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </Button>
                </>
              )}

              {relStatus === "NONE" && (
                <Button
                  type="button"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => sendMutation.mutate()}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Connect
                </Button>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Report user"
                onClick={() => setReportOpen(true)}
              >
                <Flag className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Block user"
                onClick={() => setConfirmBlockOpen(true)}
              >
                <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {profile.bio && (
            <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
              {profile.bio}
            </p>
          )}

          {profile.sharedInterests.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)]">
                <Sparkles className="h-3.5 w-3.5" />
                Shared Interests ({profile.sharedInterests.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {profile.sharedInterests.map((interest) => (
                  <Badge key={interest.id}>{interest.name}</Badge>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--foreground)]">
              All Interests
            </p>
            <div className="flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <Badge key={interest.id} variant="outline">
                  {interest.name}
                </Badge>
              ))}
            </div>
          </div>

          {mutualFriendsQuery.data && mutualFriendsQuery.data.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                Mutual Friends ({mutualFriendsQuery.data.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {mutualFriendsQuery.data.map((mutual) => (
                  <Link
                    key={mutual.userId}
                    href={userProfileHref(mutual.userId)}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--foreground)] transition hover:border-violet-300 dark:hover:border-[var(--primary)]/60 hover:bg-[var(--surface-muted)]"
                  >
                    <Avatar
                      src={mutual.avatarUrl}
                      name={mutual.displayName}
                      gender={mutual.gender}
                      className="h-5 w-5 text-[10px] ring-0"
                    />
                    {mutual.displayName}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {userPostsQuery.data && userPostsQuery.data.items.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-[var(--foreground)]">
            Posts
          </h2>
          <div className="space-y-4">
            {userPostsQuery.data.items.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      )}

      <Modal
        open={confirmUnfriendOpen}
        onClose={() => setConfirmUnfriendOpen(false)}
        title="Remove friend?"
        description={`Remove ${profile.displayName} from your friends list?`}
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmUnfriendOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={unfriendMutation.isPending}
            onClick={() => unfriendMutation.mutate()}
          >
            Remove
          </Button>
        </div>
      </Modal>

      <Modal
        open={confirmBlockOpen}
        onClose={() => setConfirmBlockOpen(false)}
        title={`Block ${profile.displayName}?`}
        description="Blocking removes any friendship and hides you from each other across discovery, feed, requests, and chat."
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmBlockOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={blockMutation.isPending}
            onClick={() => blockMutation.mutate()}
          >
            Block User
          </Button>
        </div>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="USER"
        targetId={userId}
        title={`Report ${profile.displayName}`}
      />
    </div>
  );
}
