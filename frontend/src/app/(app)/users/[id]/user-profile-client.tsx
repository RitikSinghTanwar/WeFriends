"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Brush,
  Check,
  ChevronLeft,
  Clock,
  Flag,
  Lock,
  MoreHorizontal,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AvatarMakeoverModal } from "@/components/doodle/avatar-makeover-modal";
import { ReportModal } from "@/components/safety/report-modal";
import { StoryViewerModal } from "@/components/stories/story-viewer-modal";
import { Avatar } from "@/components/ui/avatar";
import { PostCard } from "@/components/feed/post-card";
import { BrandWordmark } from "@/components/ui/brand-wordmark";
import { Button } from "@/components/ui/button";
import { DoodleLoader } from "@/components/ui/doodle-loader";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { useCurrentUser } from "@/hooks/use-auth";
import { useStoryTrays } from "@/hooks/use-stories";
import { ApiError, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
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
import {
  startOrGetConversation,
  upsertConversationInCache,
} from "@/services/chat";
import { fetchPublicProfile } from "@/services/profile";
import { fetchUserAvatarMakeover, sendAvatarMakeover } from "@/services/makeovers";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);
  const [makeoverModalOpen, setMakeoverModalOpen] = useState(false);
  const { data: currentUser } = useCurrentUser();
  const { trays: storyTrays, trayIndexByUserId } = useStoryTrays(Boolean(currentUser));
  const peerStoryTrayIdx = userId ? (trayIndexByUserId.get(userId) ?? -1) : -1;
  const hasPeerStory = peerStoryTrayIdx >= 0;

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

  const userMakeoverQuery = useQuery({
    queryKey: ["user-avatar-makeover", userId],
    queryFn: () => fetchUserAvatarMakeover(userId),
    enabled: Boolean(userId) && Boolean(profile) && Boolean(currentUser) && currentUser?.id !== userId,
    retry: false,
  });

  const sendMakeoverMutation = useMutation({
    mutationFn: (strokesJson: string) => sendAvatarMakeover(userId, strokesJson),
    onSuccess: () => {
      setMakeoverModalOpen(false);
      pushToast({
        title: "Avatar makeover sent!",
        description: `${profile?.displayName ?? "Your friend"} can preview & wear it for 24h.`,
        variant: "info",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send makeover",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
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
      queryClient.invalidateQueries({ queryKey: ["conversations"] }),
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
      upsertConversationInCache(queryClient, conv);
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
    return <DoodleLoader label="Loading profile..." />;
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
    <div className="flex min-h-screen flex-col bg-[var(--surface)]">
      {/* Top dark hero banner matching Image 4 mockup */}
      <div className="relative h-32 sm:h-40 w-full bg-gradient-to-br from-[#0d1117] via-[#111827] to-[#1e293b] px-4 pt-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <Link href="/discover" className="text-white">
            <BrandWordmark className="text-2xl" />
          </Link>

          <div className="relative">
            {relStatus !== "SELF" && (
              <button
                type="button"
                aria-label="Profile options"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            )}
            {menuOpen && (
              <div className="absolute right-0 top-12 z-30 min-w-[160px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-xl">
                {relStatus === "FRIENDS" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmUnfriendOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    Unfriend
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Report user
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmBlockOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Block user
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rounded overlapping white sheet */}
      <div className="relative z-10 -mt-6 flex-1 rounded-t-[28px] bg-[var(--surface)] px-5 pb-28 pt-3">
        <div className="mx-auto max-w-xl space-y-5">
          <div className="mx-auto h-1 w-9 rounded-full bg-[var(--border)]" />

          <div className="flex flex-col items-center text-center">
            <button
              type="button"
              onClick={() => {
                if (hasPeerStory) setStoryViewerOpen(true);
              }}
              aria-label={hasPeerStory ? `View ${profile.displayName}'s story` : profile.displayName}
              className={cn(
                "rounded-full p-[3px] transition",
                hasPeerStory
                  ? "ring-2 ring-[var(--primary)] cursor-pointer active:scale-95"
                  : "cursor-default"
              )}
            >
              <Avatar
                userId={profile.userId}
                src={profile.avatarUrl}
                name={profile.displayName}
                gender={profile.gender}
                makeoverStrokesJson={userMakeoverQuery.data?.active?.strokesJson}
                className="h-24 w-24 text-2xl ring-2 ring-[var(--border)] shadow-md"
              />
            </button>
            {userMakeoverQuery.data?.active && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                <Sparkles className="h-3 w-3" />
                Doodled by @{userMakeoverQuery.data.active.artistUsername}
              </span>
            )}
            {hasPeerStory && (
              <button
                type="button"
                onClick={() => setStoryViewerOpen(true)}
                className="mt-1.5 text-[11px] font-semibold text-[var(--foreground)] underline underline-offset-2"
              >
                View active story
              </button>
            )}
            <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[var(--foreground)]">
              {profile.displayName}
              {profile.age != null ? `, ${profile.age}` : ""}
            </h1>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {[
                [profile.areaLabel, profile.city].filter(Boolean).join(", "),
                profile.gender,
                `${profile.mutualFriendsCount} mutual friends`,
              ]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>

          {profile.bio && (
            <div className="rounded-2xl bg-[var(--surface-muted)] p-4 text-sm leading-relaxed text-[var(--foreground)]">
              {profile.bio}
            </div>
          )}

          {profile.sharedInterests.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--foreground)]">
                Shared Interests ({profile.sharedInterests.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {profile.sharedInterests.map((interest) => (
                  <span
                    key={interest.id}
                    className="rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--primary-foreground)]"
                  >
                    {interest.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.interests.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--foreground)]">
                All Interests
              </p>
              <div className="flex flex-wrap gap-1.5">
                {profile.interests.map((interest) => (
                  <span
                    key={interest.id}
                    className="rounded-full bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)]"
                  >
                    {interest.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {mutualFriendsQuery.data && mutualFriendsQuery.data.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--foreground)]">
                <Users className="h-3.5 w-3.5" />
                Mutual Friends ({mutualFriendsQuery.data.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {mutualFriendsQuery.data.map((mutual) => (
                  <Link
                    key={mutual.userId}
                    href={userProfileHref(mutual.userId)}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                  >
                    <Avatar
                      userId={mutual.userId}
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

          {userPostsQuery.data && userPostsQuery.data.items.length > 0 && (
            <section className="space-y-3 pt-2">
              <h2 className="text-base font-bold text-[var(--foreground)]">
                Posts
              </h2>
              <div className="space-y-4">
                {userPostsQuery.data.items.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Fixed Bottom Action Bar matching Image 4 */}
      {relStatus !== "SELF" && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)]/70 bg-[var(--surface)]/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-xl items-center gap-2.5">
            {relStatus === "NONE" && (
              <Button
                type="button"
                size="md"
                disabled={actionBusy}
                onClick={() => sendMutation.mutate()}
                className="h-11 flex-1 rounded-full text-xs font-semibold"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Connect
              </Button>
            )}
            {relStatus === "FRIENDS" && (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => setConfirmUnfriendOpen(true)}
                className="h-11 flex-1 rounded-full text-xs font-semibold"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Friends
              </Button>
            )}
            {relStatus === "REQUEST_SENT" && pendingReqId && (
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={actionBusy}
                onClick={() => cancelMutation.mutate(pendingReqId)}
                className="h-11 flex-1 rounded-full text-xs font-semibold"
              >
                <Clock className="h-3.5 w-3.5" />
                Request Sent
              </Button>
            )}
            {relStatus === "REQUEST_RECEIVED" && pendingReqId && (
              <>
                <Button
                  type="button"
                  size="md"
                  disabled={actionBusy}
                  onClick={() => acceptMutation.mutate(pendingReqId)}
                  className="h-11 flex-1 rounded-full text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept Request
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={actionBusy}
                  onClick={() => rejectMutation.mutate(pendingReqId)}
                  className="h-11 rounded-full px-4 text-xs font-semibold"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </>
            )}

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={actionBusy || messageMutation.isPending}
              onClick={() => messageMutation.mutate()}
              className="h-11 flex-1 rounded-full text-xs font-semibold"
            >
              Message
            </Button>

            {userMakeoverQuery.data?.canDoodleAvatar && (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setMakeoverModalOpen(true)}
                aria-label="Doodle avatar"
                className="h-11 gap-1.5 rounded-full px-4 text-xs font-semibold"
              >
                <Brush className="h-3.5 w-3.5 text-[var(--primary)]" />
                Doodle
              </Button>
            )}
          </div>
        </div>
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

      {storyViewerOpen && peerStoryTrayIdx >= 0 && (
        <StoryViewerModal
          trays={storyTrays}
          initialTrayIndex={peerStoryTrayIdx}
          currentUserId={currentUser?.id}
          onClose={() => setStoryViewerOpen(false)}
        />
      )}

      <AvatarMakeoverModal
        open={makeoverModalOpen}
        onClose={() => setMakeoverModalOpen(false)}
        targetName={profile.displayName}
        targetAvatarUrl={profile.avatarUrl}
        targetGender={profile.gender}
        sending={sendMakeoverMutation.isPending}
        onSend={(strokesJson) => sendMakeoverMutation.mutate(strokesJson)}
      />
    </div>
  );
}
