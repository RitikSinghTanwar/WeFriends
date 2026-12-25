"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";
import { StoryViewerModal } from "@/components/stories/story-viewer-modal";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useCurrentUser } from "@/hooks/use-auth";
import { ApiError, resolveBackendMediaUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  createStory,
  fetchStoryTrays,
  uploadStoryMedia,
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
  const { data: currentUser } = useCurrentUser();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const [bgColor, setBgColor] = useState(STORY_BG_COLORS[0]);
  const [uploadedMedia, setUploadedMedia] = useState<{
    objectKey: string;
    mediaUrl: string;
  } | null>(null);

  const [viewerTrayIdx, setViewerTrayIdx] = useState<number | null>(null);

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

  const uploadMediaMutation = useMutation({
    mutationFn: uploadStoryMedia,
    onSuccess: (uploaded) => {
      setUploadedMedia(uploaded);
    },
    onError: (err) => {
      pushToast({
        title: "Story image upload failed",
        description:
          err instanceof ApiError ? err.message : "Please try a PNG or JPEG.",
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

  if (!isAuthenticated) {
    return null;
  }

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
              userId={currentUser?.id}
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
              onClick={() => setViewerTrayIdx(targetIdx)}
              className="group flex shrink-0 flex-col items-center gap-1 transition active:scale-95"
            >
              <div className="relative rounded-full p-[2.5px] ring-2 ring-[var(--foreground)]">
                <Avatar
                  userId={tray.userId}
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
            placeholder={
              uploadedMedia
                ? "Add a caption (optional)..."
                : "Write your 24h story text..."
            }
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

      {viewerTrayIdx !== null && (
        <StoryViewerModal
          trays={orderedTrays}
          initialTrayIndex={viewerTrayIdx}
          currentUserId={currentUser?.id}
          onClose={() => setViewerTrayIdx(null)}
          onAddAnother={() => setAddOpen(true)}
        />
      )}
    </>
  );
}
