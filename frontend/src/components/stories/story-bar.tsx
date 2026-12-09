"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ApiError, resolveBackendMediaUrl, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  createStory,
  deleteStory,
  fetchStoryTrays,
  uploadStoryMedia,
  type StoryTrayDto,
} from "@/services/stories";
import { useUiStore } from "@/store/ui-store";

const STORY_BG_COLORS = [
  "#111111",
  "#1e293b",
  "#4338ca",
  "#0f766e",
  "#9f1239",
  "#374151",
];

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

export function StoryBar({
  myName,
  myAvatarUrl,
  myGender,
  isAuthenticated,
}: {
  myName: string;
  myAvatarUrl?: string | null;
  myGender?: string | null;
  isAuthenticated: boolean;
}) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [bgColor, setBgColor] = useState(STORY_BG_COLORS[0]);
  const [uploadedMedia, setUploadedMedia] = useState<{
    objectKey: string;
    mediaUrl: string;
  } | null>(null);

  const [viewerTrayIdx, setViewerTrayIdx] = useState<number | null>(null);
  const [viewerItemIdx, setViewerItemIdx] = useState(0);

  const storiesQuery = useQuery({
    queryKey: ["stories"],
    queryFn: fetchStoryTrays,
    enabled: isAuthenticated,
    refetchInterval: 60000,
    retry: false,
  });

  const trays = storiesQuery.data ?? [];
  const myTrayIndex = trays.findIndex((t) => t.isMine);
  const myTray = myTrayIndex >= 0 ? trays[myTrayIndex] : null;
  const otherTrays = trays.filter((t) => !t.isMine);

  const orderedTrays = useMemo(
    () => (myTray ? [myTray, ...otherTrays] : otherTrays),
    [myTray, otherTrays]
  );

  const activeTray: StoryTrayDto | null =
    viewerTrayIdx !== null ? (orderedTrays[viewerTrayIdx] ?? null) : null;
  const activeStory =
    activeTray && activeTray.stories[viewerItemIdx]
      ? activeTray.stories[viewerItemIdx]
      : null;

  useEffect(() => {
    if (!activeTray || !activeStory) return;
    const timer = setTimeout(() => {
      if (viewerItemIdx + 1 < activeTray.stories.length) {
        setViewerItemIdx(viewerItemIdx + 1);
      } else if (
        viewerTrayIdx !== null &&
        viewerTrayIdx + 1 < orderedTrays.length
      ) {
        setViewerTrayIdx(viewerTrayIdx + 1);
        setViewerItemIdx(0);
      } else {
        setViewerTrayIdx(null);
      }
    }, 6000);
    return () => clearTimeout(timer);
  }, [activeTray, activeStory, viewerItemIdx, viewerTrayIdx, orderedTrays.length]);

  const uploadMediaMutation = useMutation({
    mutationFn: uploadStoryMedia,
    onSuccess: (uploaded) => {
      setUploadedMedia(uploaded);
    },
    onError: (err) => {
      pushToast({
        title: "Story image upload failed",
        description: err instanceof ApiError ? err.message : "Please try a PNG or JPEG.",
        variant: "warning",
      });
    },
  });

  const createStoryMutation = useMutation({
    mutationFn: () =>
      createStory({
        mediaKey: uploadedMedia?.objectKey ?? null,
        caption: caption.trim() || null,
        backgroundColor: bgColor,
      }),
    onSuccess: async () => {
      setAddOpen(false);
      setCaption("");
      setUploadedMedia(null);
      await queryClient.invalidateQueries({ queryKey: ["stories"] });
      pushToast({ title: "Story added (visible for 24 hours)" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not share story",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deleteStoryMutation = useMutation({
    mutationFn: (storyId: string) => deleteStory(storyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["stories"] });
      if (activeTray && activeTray.stories.length > 1) {
        setViewerItemIdx((idx) => Math.max(0, Math.min(idx, activeTray.stories.length - 2)));
      } else {
        setViewerTrayIdx(null);
        setViewerItemIdx(0);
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

  if (!isAuthenticated) {
    return null;
  }

  const goPrev = () => {
    if (!activeTray) return;
    if (viewerItemIdx > 0) {
      setViewerItemIdx(viewerItemIdx - 1);
    } else if (viewerTrayIdx !== null && viewerTrayIdx > 0) {
      const prevTray = orderedTrays[viewerTrayIdx - 1];
      setViewerTrayIdx(viewerTrayIdx - 1);
      setViewerItemIdx(Math.max(0, prevTray.stories.length - 1));
    }
  };

  const goNext = () => {
    if (!activeTray) return;
    if (viewerItemIdx + 1 < activeTray.stories.length) {
      setViewerItemIdx(viewerItemIdx + 1);
    } else if (viewerTrayIdx !== null && viewerTrayIdx + 1 < orderedTrays.length) {
      setViewerTrayIdx(viewerTrayIdx + 1);
      setViewerItemIdx(0);
    } else {
      setViewerTrayIdx(null);
    }
  };

  const canSubmitStory =
    (caption.trim().length > 0 || Boolean(uploadedMedia)) &&
    !uploadMediaMutation.isPending &&
    !createStoryMutation.isPending;

  return (
    <>
      <div
        aria-label="Stories"
        className="flex items-center gap-3 overflow-x-auto no-scrollbar px-1 py-1.5"
      >
        {/* Own Story Slot */}
        <div className="relative flex shrink-0 flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (myTray && myTray.stories.length > 0) {
                setViewerTrayIdx(0);
                setViewerItemIdx(0);
              } else {
                setAddOpen(true);
              }
            }}
            aria-label={myTray ? "View your story" : "Add your story"}
            className={cn(
              "relative rounded-full p-[2.5px] transition active:scale-95",
              myTray && myTray.stories.length > 0
                ? "ring-2 ring-[var(--foreground)]"
                : "ring-1 ring-[var(--border)]"
            )}
          >
            <Avatar
              src={myAvatarUrl}
              name={myName}
              gender={myGender}
              className="h-14 w-14 text-sm ring-2 ring-[var(--surface)]"
            />
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            aria-label="Add story"
            className="absolute bottom-4 right-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs transition hover:scale-110"
          >
            <Plus className="h-3 w-3" />
          </button>
          <span className="max-w-[64px] truncate text-[11px] font-medium text-[var(--muted-foreground)]">
            {myTray ? "Your story" : "Add story"}
          </span>
        </div>

        {/* Active Other Users' Stories */}
        {otherTrays.map((tray, i) => {
          const targetIdx = myTray ? i + 1 : i;
          return (
            <button
              key={tray.userId}
              type="button"
              onClick={() => {
                setViewerTrayIdx(targetIdx);
                setViewerItemIdx(0);
              }}
              className="group flex shrink-0 flex-col items-center gap-1 transition active:scale-95"
            >
              <div className="relative rounded-full p-[2.5px] ring-2 ring-[var(--foreground)]">
                <Avatar
                  src={tray.avatarUrl}
                  name={tray.displayName}
                  gender={tray.gender}
                  className="h-14 w-14 text-sm ring-2 ring-[var(--surface)] transition group-hover:scale-[1.03]"
                />
                {tray.stories.length > 1 && (
                  <span className="absolute -bottom-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--primary)] px-1 text-[9px] font-bold text-[var(--primary-foreground)]">
                    {tray.stories.length}
                  </span>
                )}
              </div>
              <span className="max-w-[64px] truncate text-[11px] font-medium text-[var(--foreground)]">
                {tray.displayName.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Add Story Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add to your story"
        description="Visible for 24 hours. You can remove it anytime."
      >
        <div className="space-y-4">
          <div
            style={{ backgroundColor: uploadedMedia ? "#111111" : bgColor }}
            className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-2xl p-5 text-center text-white"
          >
            {uploadedMedia ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveBackendMediaUrl(uploadedMedia.mediaUrl) ?? ""}
                  alt="Story preview"
                  className="max-h-56 w-full rounded-xl object-contain"
                />
                <button
                  type="button"
                  aria-label="Remove story image"
                  onClick={() => setUploadedMedia(null)}
                  className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <p className="whitespace-pre-wrap text-base font-medium leading-relaxed text-white/95">
                {caption.trim() || "Share a thought or upload a photo..."}
              </p>
            )}
          </div>

          {!uploadedMedia && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[var(--muted-foreground)]">
                Background:
              </span>
              <div className="flex gap-1.5">
                {STORY_BG_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    onClick={() => setBgColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={cn(
                      "h-6 w-6 rounded-full border-2 transition",
                      bgColor === hex
                        ? "border-[var(--foreground)] scale-110"
                        : "border-transparent opacity-80 hover:opacity-100"
                    )}
                  />
                ))}
              </div>
            </div>
          )}

          <Input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={uploadedMedia ? "Add a caption (optional)..." : "Write your 24h story text..."}
            maxLength={500}
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) uploadMediaMutation.mutate(file);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadMediaMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadMediaMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
              {uploadedMedia ? "Change photo" : "Add photo"}
            </Button>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!canSubmitStory}
                onClick={() => createStoryMutation.mutate()}
              >
                {createStoryMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Share Story
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Story Viewer Modal */}
      {activeTray && activeStory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeTray.displayName}'s story`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2 backdrop-blur-sm sm:p-4"
          onClick={() => setViewerTrayIdx(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: activeStory.mediaUrl
                ? "#09090b"
                : activeStory.backgroundColor || "#111111",
            }}
            className="relative flex h-[84dvh] max-h-[680px] w-full max-w-sm flex-col justify-between overflow-hidden rounded-[28px] border border-white/15 text-white shadow-2xl"
          >
            {/* Top segmented progress + header */}
            <div className="relative z-20 space-y-2.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent p-4 pb-6">
              <div className="flex gap-1">
                {activeTray.stories.map((item, idx) => (
                  <div
                    key={item.id}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                  >
                    <div
                      className={cn(
                        "h-full rounded-full bg-white transition-all duration-300",
                        idx < viewerItemIdx
                          ? "w-full"
                          : idx === viewerItemIdx
                            ? "w-full"
                            : "w-0"
                      )}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <Link
                  href={userProfileHref(activeTray.userId)}
                  onClick={() => setViewerTrayIdx(null)}
                  className="flex min-w-0 items-center gap-2.5"
                >
                  <Avatar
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

                <div className="flex shrink-0 items-center gap-1">
                  {activeStory.isOwner && (
                    <>
                      <button
                        type="button"
                        aria-label="Add another story"
                        onClick={() => {
                          setViewerTrayIdx(null);
                          setAddOpen(true);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete story"
                        disabled={deleteStoryMutation.isPending}
                        onClick={() => deleteStoryMutation.mutate(activeStory.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/80 text-white hover:bg-rose-600 disabled:opacity-50"
                      >
                        {deleteStoryMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label="Close story viewer"
                    onClick={() => setViewerTrayIdx(null)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="relative flex flex-1 items-center justify-center overflow-hidden px-5">
              {activeStory.mediaUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveBackendMediaUrl(activeStory.mediaUrl) ?? ""}
                  alt={activeStory.caption || "Story"}
                  className="max-h-full w-full rounded-2xl object-contain"
                />
              ) : (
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
                onClick={goNext}
                className="absolute inset-y-0 right-0 flex w-1/3 items-center justify-end pr-2 text-white/0 transition hover:text-white/80"
              >
                <ChevronRight className="h-6 w-6 rounded-full bg-black/40 p-1" />
              </button>
            </div>

            {/* Bottom caption for photo stories */}
            <div className="relative z-20 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-4 pt-6">
              {activeStory.mediaUrl && activeStory.caption ? (
                <p className="text-center text-sm font-medium text-white/95">
                  {activeStory.caption}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
