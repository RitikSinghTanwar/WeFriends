"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MoreVertical,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { ApiError, resolveBackendMediaUrl, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { sendRestMessage, startOrGetConversation } from "@/services/chat";
import {
  deleteStory,
  formatStoryReplyMessage,
  STORY_REACTION_EMOJIS,
  toggleStoryReaction,
  type StoryTrayDto,
} from "@/services/stories";
import { useUiStore } from "@/store/ui-store";

const STORY_DURATION_MS = 6000;

function formatStoryAge(iso: string): string {
  const diffMin = Math.max(
    1,
    Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  );
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  return `${hrs}h ago`;
}

function formatTimeLeft(expiresIso: string): string {
  const remainingMs = new Date(expiresIso).getTime() - Date.now();
  if (remainingMs <= 0) return "Expired";
  const hrs = Math.floor(remainingMs / 3600000);
  if (hrs >= 1) return `${hrs}h left`;
  const mins = Math.max(1, Math.floor(remainingMs / 60000));
  return `${mins}m left`;
}

export function StoryViewerModal({
  trays,
  initialTrayIndex,
  currentUserId,
  onClose,
  onAddAnother,
}: {
  trays: StoryTrayDto[];
  initialTrayIndex: number;
  currentUserId?: string;
  onClose: () => void;
  onAddAnother?: () => void;
}) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [trayIdx, setTrayIdx] = useState(initialTrayIndex);
  const [itemIdx, setItemIdx] = useState(0);
  const [progressState, setProgressState] = useState<{ storyId: string; pct: number }>({
    storyId: "",
    pct: 0,
  });
  const [paused, setPaused] = useState(false);
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const elapsedRef = useRef<{ storyId: string; ms: number }>({ storyId: "", ms: 0 });

  const activeTray = trays[trayIdx] ?? null;
  const activeStory =
    activeTray && activeTray.stories[itemIdx]
      ? activeTray.stories[itemIdx]
      : null;

  const progressPct =
    activeStory && progressState.storyId === activeStory.id
      ? progressState.pct
      : 0;

  const advanceNext = useCallback(() => {
    elapsedRef.current = { storyId: "", ms: 0 };
    setProgressState({ storyId: "", pct: 0 });
    setReplyText("");
    if (activeTray && itemIdx + 1 < activeTray.stories.length) {
      setItemIdx(itemIdx + 1);
    } else if (trayIdx + 1 < trays.length) {
      setTrayIdx(trayIdx + 1);
      setItemIdx(0);
    } else {
      onClose();
    }
  }, [activeTray, itemIdx, trayIdx, trays.length, onClose]);

  const goPrev = () => {
    elapsedRef.current = { storyId: "", ms: 0 };
    setProgressState({ storyId: "", pct: 0 });
    setReplyText("");
    if (itemIdx > 0) {
      setItemIdx(itemIdx - 1);
    } else if (trayIdx > 0) {
      const prevTray = trays[trayIdx - 1];
      setTrayIdx(trayIdx - 1);
      setItemIdx(Math.max(0, prevTray.stories.length - 1));
    }
  };

  // Smooth progress bar timer (fills 0% -> 100% over STORY_DURATION_MS)
  useEffect(() => {
    if (!activeTray || !activeStory || paused || ownerMenuOpen) return;

    const storyId = activeStory.id;
    if (elapsedRef.current.storyId !== storyId) {
      elapsedRef.current = { storyId, ms: 0 };
    }

    let rafId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const dt = now - lastTick;
      lastTick = now;
      if (elapsedRef.current.storyId !== storyId) {
        elapsedRef.current = { storyId, ms: 0 };
      }
      elapsedRef.current.ms += dt;
      const pct = Math.min(100, (elapsedRef.current.ms / STORY_DURATION_MS) * 100);
      setProgressState({ storyId, pct });
      if (pct >= 100) {
        advanceNext();
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [activeTray, activeStory, paused, ownerMenuOpen, advanceNext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const deleteStoryMutation = useMutation({
    mutationFn: (storyId: string) => deleteStory(storyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["stories"] });
      if (activeTray && activeTray.stories.length > 1) {
        setItemIdx((idx) =>
          Math.max(0, Math.min(idx, activeTray.stories.length - 2))
        );
      } else {
        onClose();
      }
      pushToast({ title: "Story deleted", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not delete story",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const reactMutation = useMutation({
    mutationFn: ({ storyId, emoji }: { storyId: string; emoji: string }) =>
      toggleStoryReaction(storyId, emoji),
    onSuccess: (updatedStory) => {
      queryClient.setQueryData<StoryTrayDto[]>(["stories"], (prev) => {
        if (!prev) return prev;
        return prev.map((tray) => ({
          ...tray,
          stories: tray.stories.map((s) =>
            s.id === updatedStory.id ? updatedStory : s
          ),
        }));
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not react to story",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const replyMutation = useMutation({
    mutationFn: async ({
      recipientId,
      storyCaption,
      body,
    }: {
      recipientId: string;
      storyCaption?: string | null;
      body: string;
    }) => {
      const conv = await startOrGetConversation(recipientId);
      const formatted = formatStoryReplyMessage(storyCaption, body);
      return sendRestMessage(conv.id, formatted);
    },
    onSuccess: async () => {
      setReplyText("");
      setPaused(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["conversation-messages"] }),
      ]);
      pushToast({
        title: `Replied to ${activeTray?.displayName ?? "story"}`,
        description: "Sent in Chats.",
      });
    },
    onError: (err) => {
      setPaused(false);
      pushToast({
        title: "Could not send story reply",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  if (!activeTray || !activeStory) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activeTray.displayName}'s story`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onMouseDown={() => setPaused(true)}
        onMouseUp={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        style={{
          backgroundColor: activeStory.mediaUrl
            ? "#09090b"
            : activeStory.backgroundColor || "#111111",
        }}
        className="relative flex h-[86dvh] max-h-[700px] w-full max-w-sm flex-col justify-between overflow-hidden rounded-[28px] border border-white/15 text-white shadow-2xl"
      >
        {activeStory.mediaUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolveBackendMediaUrl(activeStory.mediaUrl) ?? ""}
            alt={activeStory.caption || "Story"}
            className="absolute inset-0 z-0 h-full w-full object-cover"
          />
        )}

        {/* Top live-filling segmented progress + author header */}
        <div className="relative z-20 space-y-2.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent p-4 pb-6">
          <div className="flex gap-1" aria-label="Story progress">
            {activeTray.stories.map((item, idx) => {
              const fillWidth =
                idx < itemIdx ? 100 : idx === itemIdx ? progressPct : 0;
              return (
                <div
                  key={item.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                >
                  <div
                    style={{ width: `${fillWidth}%` }}
                    className="h-full rounded-full bg-white transition-none"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Link
              href={userProfileHref(activeTray.userId)}
              onClick={onClose}
              className="flex min-w-0 items-center gap-2.5"
            >
              <Avatar
                userId={activeTray.userId}
                src={activeTray.avatarUrl}
                name={activeTray.displayName}
                gender={activeTray.gender}
                className="h-9 w-9 ring-1 ring-white/40"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {activeTray.displayName}
                </p>
                <p className="flex items-center gap-1.5 text-[11px] text-white/75">
                  <span>{formatStoryAge(activeStory.createdAt)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Clock className="h-2.5 w-2.5" />
                    {formatTimeLeft(activeStory.expiresAt)}
                  </span>
                </p>
              </div>
            </Link>

            <div className="relative flex shrink-0 items-center gap-1">
              {activeStory.isOwner && (
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Story options"
                    aria-expanded={ownerMenuOpen}
                    onClick={() => setOwnerMenuOpen((v) => !v)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                  {ownerMenuOpen && (
                    <div className="absolute right-0 top-10 z-30 min-w-[155px] rounded-2xl border border-white/15 bg-zinc-900/95 p-1.5 text-white shadow-2xl backdrop-blur-md">
                      {onAddAnother && (
                        <button
                          type="button"
                          onClick={() => {
                            setOwnerMenuOpen(false);
                            onClose();
                            onAddAnother();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-white hover:bg-white/10"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add story
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={deleteStoryMutation.isPending}
                        onClick={() => {
                          setOwnerMenuOpen(false);
                          deleteStoryMutation.mutate(activeStory.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-400 hover:bg-rose-500/15 disabled:opacity-50"
                      >
                        {deleteStoryMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        Delete story
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                aria-label="Close story viewer"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Story Canvas */}
        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5">
          {!activeStory.mediaUrl && (
            <p className="whitespace-pre-wrap text-center text-xl font-semibold leading-relaxed text-white">
              {activeStory.caption}
            </p>
          )}

          {/* Prev / Next tap zones */}
          <button
            type="button"
            aria-label="Previous story"
            onClick={goPrev}
            className="absolute inset-y-0 left-0 flex w-1/3 items-center justify-start pl-2 text-white/0 transition hover:text-white/80"
          >
            <ChevronLeft className="h-6 w-6 rounded-full bg-black/40 p-1" />
          </button>
          <button
            type="button"
            aria-label="Next story"
            onClick={advanceNext}
            className="absolute inset-y-0 right-0 flex w-1/3 items-center justify-end pr-2 text-white/0 transition hover:text-white/80"
          >
            <ChevronRight className="h-6 w-6 rounded-full bg-black/40 p-1" />
          </button>
        </div>

        {/* Bottom Caption, Reactions & Reply Bar */}
        <div
          className="relative z-20 space-y-2.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-4 pt-6"
          onClick={(e) => e.stopPropagation()}
        >
          {activeStory.mediaUrl && activeStory.caption && (
            <p className="text-center text-sm font-medium text-white/95">
              {activeStory.caption}
            </p>
          )}

          {/* Live Reactions summary badges */}
          {activeStory.reactions && activeStory.reactions.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {activeStory.reactions.map((badge) => {
                const isMine =
                  badge.reactedByViewer ||
                  (Boolean(currentUserId) &&
                    (badge.reactorIds ?? []).includes(currentUserId!));
                return (
                  <button
                    key={badge.emoji}
                    type="button"
                    onClick={() =>
                      reactMutation.mutate({
                        storyId: activeStory.id,
                        emoji: badge.emoji,
                      })
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition",
                      isMine
                        ? "bg-white text-black"
                        : "bg-white/20 text-white hover:bg-white/30"
                    )}
                  >
                    <span>{badge.emoji}</span>
                    <span>{badge.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Emoji Reaction Picker */}
          <div className="flex items-center justify-center gap-1.5">
            {STORY_REACTION_EMOJIS.map((emoji) => {
              const active = activeStory.reactions?.some(
                (r) =>
                  r.emoji === emoji &&
                  (r.reactedByViewer ||
                    (Boolean(currentUserId) &&
                      (r.reactorIds ?? []).includes(currentUserId!)))
              );
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`React with ${emoji}`}
                  disabled={reactMutation.isPending}
                  onClick={() =>
                    reactMutation.mutate({ storyId: activeStory.id, emoji })
                  }
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full text-base transition hover:scale-110 active:scale-95",
                    active
                      ? "bg-white text-black ring-2 ring-white"
                      : "bg-white/15 hover:bg-white/25"
                  )}
                >
                  {emoji}
                </button>
              );
            })}
          </div>

          {/* Reply Bar when viewing someone else's story */}
          {!activeStory.isOwner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = replyText.trim();
                if (!trimmed || replyMutation.isPending) return;
                setPaused(true);
                replyMutation.mutate({
                  recipientId: activeTray.userId,
                  storyCaption: activeStory.caption,
                  body: trimmed,
                });
              }}
              className="flex items-center gap-2 pt-0.5"
            >
              <input
                type="text"
                value={replyText}
                onFocus={() => setPaused(true)}
                onBlur={() => {
                  if (!replyMutation.isPending) setPaused(false);
                }}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${activeTray.displayName}...`}
                maxLength={500}
                className="h-10 min-w-0 flex-1 rounded-full border border-white/25 bg-white/10 px-4 text-xs text-white placeholder:text-white/65 focus:border-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send story reply"
                disabled={!replyText.trim() || replyMutation.isPending}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black transition hover:bg-white/90 disabled:opacity-45"
              >
                {replyMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
