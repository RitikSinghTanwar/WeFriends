"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  BarChart3,
  Camera,
  Check,
  CheckCheck,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  PenTool,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Sticker,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { CameraCaptureModal } from "@/components/chats/camera-capture-modal";
import { GroupAvatar } from "@/components/chats/group-avatar";
import { GroupInfoModal } from "@/components/chats/group-info-modal";
import { LiveLocationMapModal } from "@/components/chats/live-location-map-modal";
import { LiveLocationModal } from "@/components/chats/live-location-modal";
import { LocationMessageCard } from "@/components/chats/location-message-card";
import { PhotoSendModal } from "@/components/chats/photo-send-modal";
import { PollComposerModal } from "@/components/chats/poll-composer-modal";
import { PollMessageCard } from "@/components/chats/poll-message-card";
import { StickerMessage } from "@/components/chats/sticker-message";
import { StickerPickerPanel } from "@/components/chats/sticker-picker";
import { ViewOncePhotoModal } from "@/components/chats/view-once-photo-modal";
import {
  DoodleCanvasModal,
  DoodleMessageCard,
  parseDoodlePayload,
} from "@/components/doodle/doodle-canvas-modal";
import { ToonAvatarPicker } from "@/components/profile/toon-avatar-picker";
import { StoryViewerModal } from "@/components/stories/story-viewer-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DoodleLoader } from "@/components/ui/doodle-loader";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { useChatStomp } from "@/hooks/use-chat-stomp";
import { useStoryTrays } from "@/hooks/use-stories";
import { ApiError, resolveBackendMediaUrl, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { startCall, useCallStore, type CallHistoryEntry } from "@/lib/webrtc-call";
import {
  acceptMessageRequest,
  createGroupConversation,
  deleteChatMessage,
  fetchConversationMessages,
  fetchConversations,
  markConversationRead,
  MAX_CHAT_ATTACHMENT_BYTES,
  MESSAGE_REACTION_EMOJIS,
  openViewOncePhoto,
  rejectMessageRequest,
  sendChatAttachment,
  sendChatSticker,
  sendDoodleMessage,
  sendRestMessage,
  sendTypingSignal,
  shareLiveLocation,
  toggleMessageReaction,
  updateLiveLocation,
  uploadGroupPhoto,
  voteChatPoll,
  type ChatErrorEventDto,
  type ChatStreamEventDto,
  type ConversationSummaryDto,
  type GroupManageMode,
  type MessagePageResponseDto,
  type MessageViewDto,
  type StickerProvider,
} from "@/services/chat";
import { fetchFriends } from "@/services/friendship";
import { haversineMeters } from "@/services/geo";
import { useUiStore } from "@/store/ui-store";

function formatShortTime(iso?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function TypingDots({ size = "sm" }: { size?: "sm" | "md" }) {
  const dotClass = size === "md" ? "h-2 w-2" : "h-1 w-1";
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      <span
        className={cn(
          "animate-bounce rounded-full bg-[var(--primary)]/85 [animation-delay:-0.3s]",
          dotClass
        )}
      />
      <span
        className={cn(
          "animate-bounce rounded-full bg-[var(--primary)]/85 [animation-delay:-0.15s]",
          dotClass
        )}
      />
      <span
        className={cn(
          "animate-bounce rounded-full bg-[var(--primary)]/85",
          dotClass
        )}
      />
    </span>
  );
}

function formatBytesShort(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ChatMessageBubble({
  msg,
  isMine,
  isGroup,
  currentUserId,
  peerDisplayName,
  highlighted,
  canDelete,
  onReply,
  onReact,
  onDelete,
  onVotePoll,
  onOpenViewOnce,
  onOpenLiveMap,
  onStopLocation,
  onJumpToMessage,
}: {
  msg: MessageViewDto;
  isMine: boolean;
  isGroup?: boolean;
  currentUserId?: string;
  peerDisplayName: string;
  highlighted: boolean;
  canDelete: boolean;
  onReply: (msg: MessageViewDto) => void;
  onReact: (messageId: string, emoji: string) => void;
  onDelete: (messageId: string) => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onOpenViewOnce: (messageId: string) => void;
  onOpenLiveMap: (messageId: string) => void;
  onStopLocation: (messageId: string) => void;
  onJumpToMessage: (messageId: string) => void;
}) {
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const offsetXRef = useRef(0);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const isDeleted = msg.deleted || msg.messageType === "DELETED";
  const canReply = !msg.id.startsWith("temp-") && !isDeleted;
  const canOpenActions = canReply || (canDelete && !msg.id.startsWith("temp-") && !isDeleted);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => () => clearLongPress(), []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canReply || e.touches.length !== 1) return;
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY, active: false };
    offsetXRef.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || !canReply || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (!start.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        swipeStartRef.current = null;
        return;
      }
      if (dx > 10 && dx > Math.abs(dy) * 1.25) {
        start.active = true;
      } else {
        return;
      }
    }

    const clamped = Math.max(0, Math.min(dx * 0.65, 64));
    offsetXRef.current = clamped;
    setDragging(true);
    setOffsetX(clamped);
  };

  const finishSwipe = () => {
    if (offsetXRef.current >= 42 && canReply) {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(10);
      }
      onReply(msg);
    }
    swipeStartRef.current = null;
    offsetXRef.current = 0;
    setDragging(false);
    setOffsetX(0);
  };

  const replySenderName =
    msg.replyTo && msg.replyTo.senderId === msg.senderId
      ? isMine
        ? "You"
        : peerDisplayName
      : isMine
        ? peerDisplayName
        : "You";

  return (
    <div
      data-message-id={msg.id}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishSwipe}
      onTouchCancel={finishSwipe}
      className={cn(
        "group relative flex flex-col select-none sm:select-text",
        isMine ? "items-end" : "items-start"
      )}
    >
      {offsetX > 4 && (
        <span
          aria-hidden="true"
          style={{ opacity: Math.min(offsetX / 42, 1) }}
          className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--primary)] shadow-2xs"
        >
          <Reply className="h-3.5 w-3.5" />
        </span>
      )}

      <div
        style={{
          transform: offsetX > 0 ? `translateX(${offsetX}px)` : undefined,
        }}
        className={cn(
          "flex max-w-[85%] items-center gap-1.5 sm:max-w-[78%]",
          isMine ? "flex-row-reverse" : "flex-row",
          !dragging && "transition-transform duration-150 ease-out"
        )}
      >
        <div className="relative min-w-0">
          {pickerOpen && canOpenActions && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setPickerOpen(false)}
                className="fixed inset-0 z-20"
              />
              <div
                className={cn(
                  "absolute bottom-full mb-1.5 z-30 flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 shadow-xl",
                  isMine ? "right-0" : "left-0"
                )}
              >
                {MESSAGE_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`React with ${emoji}`}
                    onClick={() => {
                      setPickerOpen(false);
                      onReact(msg.id, emoji);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-base transition hover:scale-125 hover:bg-[var(--surface-muted)]"
                  >
                    {emoji}
                  </button>
                ))}
                {canDelete && (
                  <>
                    <span className="mx-0.5 h-5 w-px bg-[var(--border)]" />
                    <button
                      type="button"
                      aria-label="Delete message"
                      title="Delete message"
                      onClick={() => {
                        setPickerOpen(false);
                        onDelete(msg.id);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-rose-500 transition hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          <div
            onPointerDown={(e) => {
              if (!canOpenActions || e.button === 2) return;
              clearLongPress();
              pressOriginRef.current = { x: e.clientX, y: e.clientY };
              longPressTimerRef.current = setTimeout(() => {
                if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                  navigator.vibrate(12);
                }
                setPickerOpen(true);
              }, 450);
            }}
            onPointerMove={(e) => {
              if (!pressOriginRef.current) return;
              const dx = Math.abs(e.clientX - pressOriginRef.current.x);
              const dy = Math.abs(e.clientY - pressOriginRef.current.y);
              if (dx > 8 || dy > 8) {
                clearLongPress();
              }
            }}
            onPointerUp={clearLongPress}
            onPointerCancel={clearLongPress}
            onContextMenu={(e) => {
              if (!canOpenActions) return;
              e.preventDefault();
              clearLongPress();
              setPickerOpen(true);
            }}
            onDoubleClick={() => {
              if (canReply) onReact(msg.id, "❤️");
            }}
            className={cn(
              "min-w-0 cursor-pointer rounded-2xl text-sm transition",
              msg.messageType === "STICKER" && !isDeleted
                ? "p-1 bg-transparent shadow-none"
                : isDeleted
                  ? "border border-[var(--border)]/60 bg-[var(--surface-muted)]/60 px-3.5 py-2 text-[var(--muted-foreground)] italic"
                  : isMine
                    ? "rounded-br-sm bg-[var(--primary)] px-3.5 py-2 text-[var(--primary-foreground)] shadow-2xs"
                    : "rounded-bl-sm border border-[var(--border)]/70 bg-[var(--surface-muted)] px-3.5 py-2 text-[var(--foreground)] shadow-2xs",
              highlighted && "ring-2 ring-amber-400 ring-offset-2"
            )}
          >
            {isGroup && !isMine && !isDeleted && msg.senderDisplayName && (
              <p className="mb-0.5 text-[11px] font-semibold text-[var(--foreground)] opacity-75">
                {msg.senderDisplayName}
              </p>
            )}
            {msg.replyTo && !isDeleted && (
              <button
                type="button"
                onClick={() => onJumpToMessage(msg.replyTo!.messageId)}
                className={cn(
                  "mb-1.5 block w-full rounded-xl border-l-2 px-2.5 py-1.5 text-left text-xs transition",
                  isMine
                    ? "border-current/60 bg-white/15 opacity-95 hover:bg-white/25"
                    : "border-[var(--primary)] bg-[var(--surface)]/80 text-[var(--foreground)] hover:bg-[var(--surface)]"
                )}
              >
                <p className="font-semibold text-[11px] opacity-90">
                  {replySenderName}
                </p>
                <p className="line-clamp-2 break-words opacity-85">
                  {msg.replyTo.body}
                </p>
              </button>
            )}
            {isDeleted ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <Ban className="h-3.5 w-3.5 opacity-70" />
                  <span>This message was deleted</span>
                </span>
                <span className="ml-auto text-[10px] not-italic opacity-70">
                  {formatShortTime(msg.createdAt)}
                </span>
              </div>
            ) : msg.messageType === "STICKER" && msg.sticker ? (
              <div className="space-y-1">
                <StickerMessage sticker={msg.sticker} />
                <div
                  className={cn(
                    "flex items-center justify-end gap-1 whitespace-nowrap text-[10px] leading-none text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </div>
              </div>
            ) : msg.messageType === "IMAGE" && msg.attachment ? (
              <div className="space-y-1.5">
                {msg.attachment.viewOnce ? (
                  msg.attachment.viewedAt ? (
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs italic opacity-80",
                        isMine
                          ? "border-[var(--primary-foreground)]/25 bg-[var(--primary-foreground)]/10"
                          : "border-[var(--border)] bg-[var(--surface)]"
                      )}
                    >
                      <EyeOff className="h-4 w-4 shrink-0" />
                      <span>Opened</span>
                    </div>
                  ) : isMine ? (
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--primary-foreground)]/25 bg-[var(--primary-foreground)]/10 px-3 py-2 text-xs">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--primary-foreground)]/65 text-[10px] font-bold">
                        1
                      </span>
                      <span>View-once photo sent</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenViewOnce(msg.id);
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-[var(--primary)]/40 bg-[var(--surface)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                    >
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[11px] font-bold text-[var(--primary-foreground)]">
                        1
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5 text-[var(--primary)]" />
                        Tap to view photo once
                      </span>
                    </button>
                  )
                ) : msg.attachment.mediaUrl ? (
                  <a
                    href={resolveBackendMediaUrl(msg.attachment.mediaUrl) ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-xl"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveBackendMediaUrl(msg.attachment.mediaUrl) ?? ""}
                      alt={msg.attachment.fileName || "Photo"}
                      className="max-h-64 w-full rounded-xl object-cover"
                    />
                  </a>
                ) : null}
                {msg.body &&
                  msg.body !== "Photo" &&
                  msg.body !== "View-once photo" && (
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {msg.body}
                    </p>
                  )}
                <div
                  className={cn(
                    "flex items-center justify-end gap-1 whitespace-nowrap text-[10px] leading-none",
                    isMine ? "opacity-75" : "text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </div>
              </div>
            ) : msg.messageType === "DOCUMENT" && msg.attachment ? (
              <div className="min-w-[210px] space-y-1.5">
                <div
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-2",
                    isMine
                      ? "border-[var(--primary-foreground)]/25 bg-[var(--primary-foreground)]/10"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  )}
                >
                  <FileText className="h-5 w-5 shrink-0 opacity-90" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">
                      {msg.attachment.fileName || msg.body}
                    </p>
                    {msg.attachment.sizeBytes != null && (
                      <p className="text-[10px] opacity-75">
                        {formatBytesShort(msg.attachment.sizeBytes)}
                      </p>
                    )}
                  </div>
                  {msg.attachment.mediaUrl && (
                    <a
                      href={resolveBackendMediaUrl(msg.attachment.mediaUrl) ?? undefined}
                      download={msg.attachment.fileName || "document"}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Download ${msg.attachment.fileName || "document"}`}
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition",
                        isMine
                          ? "border border-[var(--primary-foreground)]/25 bg-[var(--primary-foreground)]/12 text-[var(--primary-foreground)] hover:bg-[var(--primary-foreground)]/20"
                          : "bg-[var(--surface-muted)] text-[var(--foreground)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)]"
                      )}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
                <div
                  className={cn(
                    "flex items-center justify-end gap-1 whitespace-nowrap text-[10px] leading-none",
                    isMine ? "opacity-75" : "text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </div>
              </div>
            ) : msg.messageType === "LOCATION" && msg.location ? (
              <div className="space-y-1.5">
                <LocationMessageCard
                  location={msg.location}
                  isMine={isMine}
                  onOpenLiveMap={() => onOpenLiveMap(msg.id)}
                  onStopSharing={() => onStopLocation(msg.id)}
                />
                <div
                  className={cn(
                    "flex items-center justify-end gap-1 whitespace-nowrap text-[10px] leading-none",
                    isMine ? "opacity-75" : "text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </div>
              </div>
            ) : msg.messageType === "DOODLE" || Boolean(parseDoodlePayload(msg.body)) ? (
              <div className="space-y-1.5">
                <DoodleMessageCard payloadRaw={msg.body} isMine={isMine} />
                <div
                  className={cn(
                    "flex items-center justify-end gap-1 whitespace-nowrap text-[10px] leading-none",
                    isMine ? "opacity-75" : "text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </div>
              </div>
            ) : msg.messageType === "POLL" && msg.poll ? (
              <div className="space-y-1.5">
                <PollMessageCard
                  poll={msg.poll}
                  isMine={isMine}
                  currentUserId={currentUserId}
                  disabled={!canReply}
                  onVote={onVotePoll}
                />
                <div
                  className={cn(
                    "flex items-center justify-end gap-1 whitespace-nowrap text-[10px] leading-none",
                    isMine ? "opacity-75" : "text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </div>
              </div>
            ) : (
              /* Message text + IST timestamp on the same row */
              <div className="flex flex-wrap items-end gap-x-2 gap-y-0.5">
                <span className="min-w-0 whitespace-pre-wrap break-words">
                  {msg.body}
                </span>
                <span
                  className={cn(
                    "ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] leading-none pb-0.5",
                    isMine ? "opacity-75" : "text-[var(--muted-foreground)]"
                  )}
                >
                  <span>{formatShortTime(msg.createdAt)}</span>
                  {isMine &&
                    (msg.status === "READ" ? (
                      <CheckCheck className="h-3 w-3 opacity-90" />
                    ) : msg.status === "DELIVERED" ? (
                      <CheckCheck className="h-3 w-3" />
                    ) : (
                      <Check className="h-3 w-3" />
                    ))}
                </span>
              </div>
            )}
          </div>

          {msg.reactions && msg.reactions.length > 0 && (
            <div
              className={cn(
                "mt-1 flex flex-wrap gap-1",
                isMine ? "justify-end" : "justify-start"
              )}
            >
              {msg.reactions.map((badge) => {
                const reactedByMe =
                  (Boolean(currentUserId) &&
                    (badge.reactorIds ?? []).includes(currentUserId!)) ||
                  (badge.reactorIds?.length === 0 && badge.reactedByViewer);
                return (
                  <button
                    key={badge.emoji}
                    type="button"
                    disabled={!canReply}
                    onClick={() => onReact(msg.id, badge.emoji)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition",
                      reactedByMe
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                    )}
                  >
                    <span>{badge.emoji}</span>
                    {badge.count > 1 && <span>{badge.count}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {canReply && (
          <button
            type="button"
            aria-label="Reply to message"
            onClick={() => onReply(msg)}
            className="sr-only sm:not-sr-only flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted-foreground)] opacity-0 transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] group-hover:opacity-100"
          >
            <Reply className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

function CallHistoryBubble({ entry, isMine }: { entry: CallHistoryEntry; isMine: boolean }) {
  const Icon = entry.mediaType === "VIDEO" ? Video : Phone;
  const outcomeLabel =
    entry.outcome === "ended"
      ? entry.durationSeconds != null
        ? `${Math.floor(entry.durationSeconds / 60)}:${String(entry.durationSeconds % 60).padStart(2, "0")}`
        : "Call ended"
      : entry.outcome === "declined"
        ? isMine ? "Call declined" : "You declined"
        : entry.outcome === "missed"
          ? isMine ? "Missed call" : "Missed"
          : isMine ? "No answer" : "Missed call";
  const isMissed = entry.outcome !== "ended";
  return (
    <div className={cn("flex items-center justify-center py-1")}>
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium",
          isMissed
            ? "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400"
            : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted-foreground)]"
        )}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span>{outcomeLabel}</span>
        <span className="opacity-60">{formatShortTime(entry.timestamp)}</span>
      </div>
    </div>
  );
}

function ChatsWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialConversationId = searchParams.get("conversationId");
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const setChatThreadOpen = useUiStore((state) => state.setChatThreadOpen);
  const setActiveChatConversationId = useUiStore(
    (state) => state.setActiveChatConversationId
  );

  const { data: currentUser, isLoading: authLoading } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);

  const [manualSelection, setManualSelection] = useState<{
    baseParam: string | null;
    convId: string | null;
  } | null>(null);
  const hasManualOverride =
    manualSelection !== null && manualSelection.baseParam === initialConversationId;
  const selectedConvId = hasManualOverride
    ? manualSelection.convId
    : initialConversationId;
  const setSelectedConvId = useCallback(
    (convId: string | null) => {
      setManualSelection({ baseParam: initialConversationId, convId });
    },
    [initialConversationId]
  );
  const [inboxTab, setInboxTab] = useState<"chats" | "requests">("chats");
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [liveMessagesByConv, setLiveMessagesByConv] = useState<
    Record<string, MessageViewDto[]>
  >({});
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});
  const [replyingTo, setReplyingTo] = useState<MessageViewDto | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [storyViewerIdx, setStoryViewerIdx] = useState<number | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [trackedLocationMsgId, setTrackedLocationMsgId] = useState<string | null>(null);
  const [doodleModalOpen, setDoodleModalOpen] = useState(false);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [viewOnceViewer, setViewOnceViewer] = useState<{
    dataUrl: string;
    senderName?: string | null;
  } | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupManageMode, setGroupManageMode] = useState<GroupManageMode>("ADMIN_ONLY");
  const [groupAvatarPresetId, setGroupAvatarPresetId] = useState<string | null>(null);
  const [groupAvatarFile, setGroupAvatarFile] = useState<File | null>(null);
  const [groupAvatarPreview, setGroupAvatarPreview] = useState<string | null>(null);
  const [showCreateGroupAvatars, setShowCreateGroupAvatars] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [friendSearch, setFriendSearch] = useState("");
  const groupPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const { trays: storyTrays, trayIndexByUserId } = useStoryTrays(isAuthenticated);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingExpiryTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastRestTypingAtRef = useRef(0);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const wsConnectedRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const justSentRef = useRef(false);
  const lastScrolledConvRef = useRef<string | null>(null);
  const prependAnchorRef = useRef<{ prevScrollHeight: number; prevScrollTop: number } | null>(null);

  const effectiveSelectedId = selectedConvId;

  useEffect(() => {
    setChatThreadOpen(Boolean(effectiveSelectedId));
    return () => setChatThreadOpen(false);
  }, [effectiveSelectedId, setChatThreadOpen]);

  const pushedInboxGuardRef = useRef(false);

  const handlePopStateCallback = useCallback(() => {
    pushedInboxGuardRef.current = false;
    setSelectedConvId(null);
    setReplyingTo(null);
    setShowScrollToBottom(false);
    isNearBottomRef.current = true;
    prependAnchorRef.current = null;
  }, [setSelectedConvId]);

  // Push a single lightweight history guard only when opening a thread from the /chats inbox
  // so mobile hardware Back returns to the inbox instead of colliding with ?conversationId routes.
  useEffect(() => {
    if (typeof window === "undefined" || !effectiveSelectedId) return;

    if (!initialConversationId && !pushedInboxGuardRef.current && !window.history.state?.chatInboxGuard) {
      pushedInboxGuardRef.current = true;
      window.history.pushState({ ...(window.history.state ?? {}), chatInboxGuard: true }, "");
    }

    const handlePopState = () => {
      handlePopStateCallback();
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [effectiveSelectedId, initialConversationId, handlePopStateCallback]);

  useEffect(() => {
    return () => {
      pushedInboxGuardRef.current = false;
    };
  }, []);

  useEffect(() => {
    const expiryTimers = typingExpiryTimersRef.current;
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      Object.values(expiryTimers).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const selectConversation = useCallback((convId: string | null) => {
    setSelectedConvId(convId);
    setTrackedLocationMsgId(null);
    setReplyingTo(null);
    setShowScrollToBottom(false);
    isNearBottomRef.current = true;
    prependAnchorRef.current = null;
    if (convId === null) {
      if (searchParams.get("conversationId")) {
        pushedInboxGuardRef.current = false;
        router.replace("/chats");
      } else if (pushedInboxGuardRef.current && typeof window !== "undefined") {
        pushedInboxGuardRef.current = false;
        window.history.back();
      }
    }
  }, [router, searchParams, setSelectedConvId]);

  const conversationsQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: fetchConversations,
    enabled: isAuthenticated,
    refetchInterval: () => (wsConnectedRef.current ? false : 3000),
    retry: false,
  });

  const activeConversation = useMemo(() => {
    const list = conversationsQuery.data ?? [];
    if (!list.length) return null;
    if (effectiveSelectedId) {
      return list.find((c) => c.id === effectiveSelectedId) ?? null;
    }
    return null;
  }, [conversationsQuery.data, effectiveSelectedId]);

  const activeId = activeConversation?.id ?? effectiveSelectedId ?? null;

  useEffect(() => {
    setActiveChatConversationId(activeId);
    return () => setActiveChatConversationId(null);
  }, [activeId, setActiveChatConversationId]);

  const messagesQuery = useInfiniteQuery({
    queryKey: ["conversation-messages", activeId],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchConversationMessages(activeId!, pageParam, 30),
    getNextPageParam: (lastPage) => (lastPage.hasNext ? lastPage.page + 1 : undefined),
    enabled: Boolean(activeId),
    refetchInterval: () => (wsConnectedRef.current ? false : 3000),
    retry: false,
  });

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: fetchFriends,
    enabled: isAuthenticated,
    retry: false,
  });

  const friendIds = useMemo(
    () => new Set((friendsQuery.data ?? []).map((f) => f.userId)),
    [friendsQuery.data]
  );
  const canCallActivePeer = Boolean(
    activeConversation &&
      activeConversation.type !== "GROUP" &&
      friendIds.has(activeConversation.peer.userId)
  );

  const createGroupMutation = useMutation({
    mutationFn: async () => {
      const created = await createGroupConversation({
        title: groupName.trim(),
        memberIds: selectedFriendIds,
        manageMode: groupManageMode,
        avatarPresetId: groupAvatarFile ? null : groupAvatarPresetId,
      });
      if (groupAvatarFile) {
        return uploadGroupPhoto(created.id, groupAvatarFile);
      }
      return created;
    },
    onSuccess: async (created) => {
      setGroupModalOpen(false);
      setGroupName("");
      setGroupManageMode("ADMIN_ONLY");
      setGroupAvatarPresetId(null);
      setGroupAvatarFile(null);
      if (groupAvatarPreview) {
        URL.revokeObjectURL(groupAvatarPreview);
      }
      setGroupAvatarPreview(null);
      setShowCreateGroupAvatars(false);
      setSelectedFriendIds([]);
      setFriendSearch("");
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      selectConversation(created.id);
      pushToast({ title: `Created group "${created.title || created.peer.displayName}"` });
    },
    onError: (err) => {
      pushToast({
        title: "Could not create group",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const applyUpdatedConversation = useCallback(
    (updated: ConversationSummaryDto) => {
      queryClient.setQueryData<ConversationSummaryDto[]>(["conversations"], (prev) => {
        if (!prev) return [updated];
        const exists = prev.some((c) => c.id === updated.id);
        return exists
          ? prev.map((c) => (c.id === updated.id ? updated : c))
          : [updated, ...prev];
      });
    },
    [queryClient]
  );

  useEffect(() => {
    if (activeId && (activeConversation?.unreadCount ?? 0) > 0) {
      void markConversationRead(activeId).then(() => {
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
      });
    }
  }, [activeId, activeConversation?.unreadCount, queryClient]);

  const appendLiveMessage = useCallback(
    (incoming: MessageViewDto) => {
      setLiveMessagesByConv((prev) => {
        const existing = prev[incoming.conversationId] ?? [];
        if (existing.some((m) => m.id === incoming.id)) return prev;
        const matchedTemp = existing.find(
          (m) =>
            m.id.startsWith("temp-") &&
            m.senderId === incoming.senderId &&
            m.body === incoming.body
        );
        const mergedIncoming: MessageViewDto =
          incoming.replyTo || !matchedTemp?.replyTo
            ? incoming
            : { ...incoming, replyTo: matchedTemp.replyTo };
        const cleaned = existing.filter((m) => m !== matchedTemp);
        return {
          ...prev,
          [incoming.conversationId]: [...cleaned, mergedIncoming],
        };
      });
    },
    []
  );

  const setPeerTypingState = useCallback((conversationId: string, typing: boolean) => {
    const existingTimer = typingExpiryTimersRef.current[conversationId];
    if (existingTimer) {
      clearTimeout(existingTimer);
      delete typingExpiryTimersRef.current[conversationId];
    }
    setTypingByConv((prev) =>
      Boolean(prev[conversationId]) === typing
        ? prev
        : { ...prev, [conversationId]: typing }
    );
    if (typing) {
      typingExpiryTimersRef.current[conversationId] = setTimeout(() => {
        delete typingExpiryTimersRef.current[conversationId];
        setTypingByConv((prev) =>
          prev[conversationId] ? { ...prev, [conversationId]: false } : prev
        );
      }, 4000);
    }
  }, []);

  const applyDeliveryStatus = useCallback(
    (conversationId: string, eventType: "DELIVERED" | "READ") => {
      const targetStatus = eventType === "READ" ? "READ" : "DELIVERED";
      queryClient.setQueryData<InfiniteData<MessagePageResponseDto>>(
        ["conversation-messages", conversationId],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => {
                if (item.senderId !== currentUser?.id) return item;
                if (
                  item.status === "READ" ||
                  (targetStatus === "DELIVERED" && item.status === "DELIVERED")
                ) {
                  return item;
                }
                return { ...item, status: targetStatus };
              }),
            })),
          };
        }
      );
      setLiveMessagesByConv((prev) => {
        const existing = prev[conversationId] ?? [];
        if (existing.length === 0) return prev;
        return {
          ...prev,
          [conversationId]: existing.map((m) => {
            if (m.senderId !== currentUser?.id) return m;
            if (
              m.status === "READ" ||
              (targetStatus === "DELIVERED" && m.status === "DELIVERED")
            ) {
              return m;
            }
            return { ...m, status: targetStatus };
          }),
        };
      });
    },
    [currentUser?.id, queryClient]
  );

  const applyUpdatedMessage = useCallback(
    (updated: MessageViewDto) => {
      setLiveMessagesByConv((prev) => {
        const list = prev[updated.conversationId] ?? [];
        const idx = list.findIndex((m) => m.id === updated.id);
        if (idx === -1) return prev;
        const copy = [...list];
        copy[idx] = updated;
        return { ...prev, [updated.conversationId]: copy };
      });
      queryClient.setQueryData<InfiniteData<MessagePageResponseDto>>(
        ["conversation-messages", updated.conversationId],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === updated.id ? updated : item
              ),
            })),
          };
        }
      );
    },
    [queryClient]
  );

  const reactMessageMutation = useMutation({
    mutationFn: ({
      convId,
      messageId,
      emoji,
    }: {
      convId: string;
      messageId: string;
      emoji: string;
    }) => toggleMessageReaction(convId, messageId, emoji),
    onSuccess: (updated) => {
      applyUpdatedMessage(updated);
    },
    onError: (err) => {
      pushToast({
        title: "Could not react to message",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const votePollMutation = useMutation({
    mutationFn: ({
      convId,
      pollId,
      optionId,
    }: {
      convId: string;
      pollId: string;
      optionId: string;
    }) => voteChatPoll(convId, pollId, optionId),
    onSuccess: (updated) => {
      applyUpdatedMessage(updated);
    },
    onError: (err) => {
      pushToast({
        title: "Could not record vote",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deleteMessageMutation = useMutation({
    mutationFn: ({
      convId,
      messageId,
    }: {
      convId: string;
      messageId: string;
    }) => deleteChatMessage(convId, messageId),
    onSuccess: (deletedMsg) => {
      applyUpdatedMessage(deletedMsg);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err) => {
      pushToast({
        title: "Could not delete message",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const sendStickerMutation = useMutation({
    mutationFn: ({
      convId,
      payload,
    }: {
      convId: string;
      payload: {
        provider: StickerProvider;
        stickerId: string;
        stickerUrl?: string | null;
        animated: boolean;
      };
    }) => sendChatSticker(convId, payload),
    onSuccess: (created) => {
      justSentRef.current = true;
      setStickerPickerOpen(false);
      appendLiveMessage(created);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send sticker",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const sendAttachmentMutation = useMutation({
    mutationFn: ({
      convId,
      file,
      imageOnly,
      viewOnce,
      caption,
    }: {
      convId: string;
      file: File;
      imageOnly: boolean;
      viewOnce?: boolean;
      caption?: string;
    }) => sendChatAttachment(convId, file, { imageOnly, viewOnce, caption }),
    onSuccess: (created) => {
      justSentRef.current = true;
      setPendingPhotoFile(null);
      setCameraModalOpen(false);
      appendLiveMessage(created);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send file",
        description: err instanceof ApiError ? err.message : "File must be smaller than 5 MB.",
        variant: "warning",
      });
    },
  });

  const openViewOnceMutation = useMutation({
    mutationFn: ({
      convId,
      messageId,
    }: {
      convId: string;
      messageId: string;
    }) => openViewOncePhoto(convId, messageId),
    onSuccess: (res) => {
      applyUpdatedMessage(res.message);
      setViewOnceViewer({
        dataUrl: res.dataUrl,
        senderName: res.message.senderDisplayName,
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not open photo",
        description: err instanceof ApiError ? err.message : "This view-once photo is unavailable.",
        variant: "warning",
      });
    },
  });

  const shareLocationMutation = useMutation({
    mutationFn: ({
      convId,
      payload,
    }: {
      convId: string;
      payload: {
        latitude: number;
        longitude: number;
        label?: string;
        durationMinutes: number;
      };
    }) => shareLiveLocation(convId, payload),
    onSuccess: (created) => {
      justSentRef.current = true;
      setLocationModalOpen(false);
      appendLiveMessage(created);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err) => {
      pushToast({
        title: "Could not share location",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const sendDoodleMutation = useMutation({
    mutationFn: ({
      convId,
      doodlePayload,
    }: {
      convId: string;
      doodlePayload: string;
    }) => sendDoodleMessage(convId, doodlePayload),
    onSuccess: (created) => {
      justSentRef.current = true;
      setDoodleModalOpen(false);
      appendLiveMessage(created);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send doodle",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const updateLocationMutation = useMutation({
    mutationFn: ({
      convId,
      messageId,
      payload,
    }: {
      convId: string;
      messageId: string;
      payload: { latitude?: number; longitude?: number; stopSharing?: boolean };
    }) => updateLiveLocation(convId, messageId, payload),
    onSuccess: (updated) => {
      applyUpdatedMessage(updated);
    },
  });

  const handleConversationEvent = useCallback(
    (event: ChatStreamEventDto) => {
      if (event.eventType === "MESSAGE" && event.message) {
        const incoming = event.message;
        appendLiveMessage(incoming);
        setPeerTypingState(event.conversationId, false);
        if (incoming.senderId !== currentUser?.id) {
          void markConversationRead(event.conversationId).then(() => {
            void queryClient.invalidateQueries({ queryKey: ["conversations"] });
            void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
          });
        } else {
          void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        }
      } else if (
        (event.eventType === "REACTION" ||
          event.eventType === "POLL_UPDATED" ||
          event.eventType === "MESSAGE_UPDATED" ||
          event.eventType === "MESSAGE_DELETED") &&
        event.message
      ) {
        applyUpdatedMessage(event.message);
        if (event.eventType === "MESSAGE_DELETED") {
          void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        }
      } else if (
        event.eventType === "TYPING" &&
        event.actorId !== currentUser?.id
      ) {
        setPeerTypingState(event.conversationId, Boolean(event.typing));
      } else if (
        event.eventType === "READ" ||
        event.eventType === "DELIVERED"
      ) {
        applyDeliveryStatus(event.conversationId, event.eventType);
        void queryClient.invalidateQueries({
          queryKey: ["conversation-messages", event.conversationId],
        });
      } else if (
        event.eventType === "GROUP_UPDATED" ||
        event.eventType === "REQUEST_ACCEPTED" ||
        event.eventType === "REQUEST_REJECTED"
      ) {
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
      }
    },
    [
      appendLiveMessage,
      applyDeliveryStatus,
      applyUpdatedMessage,
      currentUser?.id,
      queryClient,
      setPeerTypingState,
    ]
  );

  const handleInboxEvent = useCallback(
    (event: ChatStreamEventDto) => {
      if (event.eventType === "MESSAGE" && event.message) {
        appendLiveMessage(event.message);
        setPeerTypingState(event.conversationId, false);
        if (
          event.conversationId === activeId &&
          event.message.senderId !== currentUser?.id
        ) {
          void markConversationRead(event.conversationId);
        }
      } else if (
        (event.eventType === "REACTION" ||
          event.eventType === "POLL_UPDATED" ||
          event.eventType === "MESSAGE_UPDATED" ||
          event.eventType === "MESSAGE_DELETED") &&
        event.message
      ) {
        applyUpdatedMessage(event.message);
        if (event.eventType === "MESSAGE_DELETED") {
          void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        }
        return;
      } else if (
        event.eventType === "TYPING" &&
        event.actorId !== currentUser?.id
      ) {
        setPeerTypingState(event.conversationId, Boolean(event.typing));
        return;
      } else if (
        event.eventType === "READ" ||
        event.eventType === "DELIVERED"
      ) {
        applyDeliveryStatus(event.conversationId, event.eventType);
      } else if (
        event.eventType === "GROUP_UPDATED" ||
        event.eventType === "REQUEST_ACCEPTED" ||
        event.eventType === "REQUEST_REJECTED"
      ) {
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
      }
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
    },
    [
      activeId,
      appendLiveMessage,
      applyDeliveryStatus,
      applyUpdatedMessage,
      currentUser?.id,
      queryClient,
      setPeerTypingState,
    ]
  );

  const handleStompError = useCallback(
    (errEvent: ChatErrorEventDto) => {
      const targetConv = errEvent.conversationId ?? activeId;
      if (targetConv) {
        setLiveMessagesByConv((prev) => {
          const list = prev[targetConv] ?? [];
          const lastTempIdx = [...list]
            .reverse()
            .findIndex((m) => m.id.startsWith("temp-"));
          if (lastTempIdx === -1) return prev;
          const idxToRemove = list.length - 1 - lastTempIdx;
          return {
            ...prev,
            [targetConv]: list.filter((_, idx) => idx !== idxToRemove),
          };
        });
      }
      const isUnavailable =
        errEvent.message?.toLowerCase().includes("no longer available") ||
        errEvent.message?.toLowerCase().includes("unavailable") ||
        errEvent.message?.toLowerCase().includes("blocked");
      pushToast({
        title: isUnavailable ? "Conversation unavailable" : "Message not sent",
        description: isUnavailable
          ? "This conversation is no longer available."
          : (errEvent.message || "Please try again."),
        variant: "warning",
      });
    },
    [activeId, pushToast]
  );

  const { connected, sendMessage: sendStompMessage, sendTyping } = useChatStomp({
    enabled: isAuthenticated,
    activeConversationId: activeId,
    onConversationEvent: handleConversationEvent,
    onInboxEvent: handleInboxEvent,
    onErrorEvent: handleStompError,
  });

  const acceptRequestMutation = useMutation({
    mutationFn: acceptMessageRequest,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] }),
      ]);
      setInboxTab("chats");
      pushToast({
        title: "Messaging accepted",
        description: "You can now chat freely without adding each other as friends.",
        variant: "info",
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

  const rejectRequestMutation = useMutation({
    mutationFn: rejectMessageRequest,
    onSuccess: async () => {
      selectConversation(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] }),
      ]);
      pushToast({ title: "Message request declined", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not decline request",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  useEffect(() => {
    wsConnectedRef.current = connected;
  }, [connected]);

  const restSendMutation = useMutation({
    mutationFn: ({
      convId,
      body,
      replyToMessageId,
    }: {
      convId: string;
      body: string;
      replyToMessageId?: string | null;
    }) => sendRestMessage(convId, body, replyToMessageId),
    onSuccess: async (msg) => {
      appendLiveMessage(msg);
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (err, vars) => {
      setLiveMessagesByConv((prev) => {
        const list = prev[vars.convId] ?? [];
        const next = list.filter((m) => !m.id.startsWith("temp-"));
        return next.length === list.length ? prev : { ...prev, [vars.convId]: next };
      });
      pushToast({
        title: "Message failed",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const peerTyping = activeId ? Boolean(typingByConv[activeId]) : false;

  const callHistory = useCallStore((s) => s.callHistory);
  const activeCallHistory = useMemo(
    () => (activeId ? callHistory.filter((e) => e.conversationId === activeId) : []),
    [callHistory, activeId]
  );

  const combinedMessages = useMemo(() => {
    const pagedNewestFirst = (messagesQuery.data?.pages ?? []).flatMap(
      (p) => p.items
    );
    const paged = [...pagedNewestFirst].reverse();
    const liveMessages = activeId ? (liveMessagesByConv[activeId] ?? []) : [];
    const map = new Map<string, MessageViewDto>();
    for (const m of paged) map.set(m.id, m);
    for (const m of liveMessages) {
      if (
        m.id.startsWith("temp-") &&
        paged.some(
          (pm) => pm.senderId === m.senderId && pm.body === m.body
        )
      ) {
        continue;
      }
      const existingPaged = map.get(m.id);
      if (existingPaged && !m.replyTo && existingPaged.replyTo) {
        map.set(m.id, { ...m, replyTo: existingPaged.replyTo });
      } else {
        map.set(m.id, m);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [messagesQuery.data?.pages, liveMessagesByConv, activeId]);

  const outgoingLocationKey = useMemo(() => {
    return combinedMessages
      .filter(
        (m) =>
          m.messageType === "LOCATION" &&
          m.senderId === currentUser?.id &&
          m.location &&
          !m.location.expired &&
          !m.deleted
      )
      .map((m) => `${m.id}:${m.location?.expiresAt ?? ""}`)
      .join("|");
  }, [combinedMessages, currentUser?.id]);

  useEffect(() => {
    if (!activeId || !currentUser?.id || !outgoingLocationKey) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      return;
    }

    const activeShares = outgoingLocationKey
      .split("|")
      .filter(Boolean)
      .map((entry) => {
        const idx = entry.indexOf(":");
        return {
          id: entry.slice(0, idx),
          expiresAt: entry.slice(idx + 1),
        };
      });
    if (activeShares.length === 0) return;

    let lastSentAt = 0;
    let lastCoords: { latitude: number; longitude: number } | null = null;

    const pushPosition = (pos: GeolocationPosition) => {
      const now = Date.now();
      const stillActive = activeShares.filter(
        (s) => s.expiresAt && new Date(s.expiresAt).getTime() > now
      );
      if (stillActive.length === 0) return;

      const movedMeters = lastCoords
        ? haversineMeters(
            lastCoords.latitude,
            lastCoords.longitude,
            pos.coords.latitude,
            pos.coords.longitude
          )
        : Number.POSITIVE_INFINITY;

      if (now - lastSentAt < 4_000) return;
      if (movedMeters < 5 && now - lastSentAt < 15_000) return;

      lastSentAt = now;
      lastCoords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };

      for (const locMsg of stillActive) {
        void updateLiveLocation(activeId, locMsg.id, {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        })
          .then((updated) => applyUpdatedMessage(updated))
          .catch(() => {});
      }
    };

    const watchId = navigator.geolocation.watchPosition(pushPosition, () => {}, {
      enableHighAccuracy: true,
      timeout: 10_000,
      maximumAge: 4_000,
    });

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [activeId, applyUpdatedMessage, currentUser?.id, outgoingLocationKey]);

  const trackedLocationMsg = useMemo(() => {
    if (!trackedLocationMsgId) return null;
    return combinedMessages.find((m) => m.id === trackedLocationMsgId) ?? null;
  }, [combinedMessages, trackedLocationMsgId]);

  const scrollToNewest = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowScrollToBottom(false);
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollToBottom(!nearBottom);
  }, []);

  const handleLoadOlder = useCallback(() => {
    const container = messagesContainerRef.current;
    if (container) {
      prependAnchorRef.current = {
        prevScrollHeight: container.scrollHeight,
        prevScrollTop: container.scrollTop,
      };
    }
    void messagesQuery.fetchNextPage();
  }, [messagesQuery]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || !activeId) return;

    if (prependAnchorRef.current && !messagesQuery.isFetchingNextPage) {
      const anchor = prependAnchorRef.current;
      prependAnchorRef.current = null;
      const diff = container.scrollHeight - anchor.prevScrollHeight;
      if (diff > 0) {
        container.scrollTop = anchor.prevScrollTop + diff;
      }
      return;
    }

    const switchingConv = lastScrolledConvRef.current !== activeId;
    if (switchingConv || justSentRef.current || isNearBottomRef.current) {
      container.scrollTop = container.scrollHeight;
      lastScrolledConvRef.current = activeId;
      justSentRef.current = false;
      isNearBottomRef.current = true;
    }
  }, [combinedMessages, peerTyping, activeId, messagesQuery.isFetchingNextPage]);

  const incomingRequests = useMemo(() => {
    return (conversationsQuery.data ?? []).filter(
      (c) =>
        c.type !== "GROUP" &&
        !friendIds.has(c.peer.userId) &&
        c.requestStatus === "PENDING" &&
        Boolean(c.requestedByUserId) &&
        c.requestedByUserId !== currentUser?.id
    );
  }, [conversationsQuery.data, currentUser?.id, friendIds]);

  const primaryConversations = useMemo(() => {
    return (conversationsQuery.data ?? []).filter(
      (c) =>
        !(
          c.type !== "GROUP" &&
          !friendIds.has(c.peer.userId) &&
          c.requestStatus === "PENDING" &&
          Boolean(c.requestedByUserId) &&
          c.requestedByUserId !== currentUser?.id
        )
    );
  }, [conversationsQuery.data, currentUser?.id, friendIds]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items =
      inboxTab === "requests" ? incomingRequests : primaryConversations;
    if (!q) return items;
    return items.filter(
      (c) =>
        c.peer.displayName.toLowerCase().includes(q) ||
        (c.title?.toLowerCase().includes(q) ?? false) ||
        (c.lastMessagePreview?.toLowerCase().includes(q) ?? false)
    );
  }, [inboxTab, incomingRequests, primaryConversations, searchQuery]);

  const isPeerFriend = Boolean(
    activeConversation &&
      activeConversation.type !== "GROUP" &&
      friendIds.has(activeConversation.peer.userId)
  );
  const activeRequestStatus = isPeerFriend
    ? "ACCEPTED"
    : (activeConversation?.requestStatus ?? "ACCEPTED");
  const isIncomingPendingRequest =
    activeRequestStatus === "PENDING" &&
    Boolean(activeConversation?.requestedByUserId) &&
    activeConversation?.requestedByUserId !== currentUser?.id;
  const isOutgoingPendingRequest =
    activeRequestStatus === "PENDING" &&
    activeConversation?.requestedByUserId === currentUser?.id;
  const isRejectedRequest = activeRequestStatus === "REJECTED";
  const senderSentCount = useMemo(
    () =>
      combinedMessages.filter((msg) => msg.senderId === currentUser?.id).length,
    [combinedMessages, currentUser?.id]
  );
  const isInitiatorLimitReached =
    isOutgoingPendingRequest && senderSentCount >= 1;
  const canSendInThread =
    !isIncomingPendingRequest && !isRejectedRequest && !isInitiatorLimitReached;

  const emitTyping = useCallback(
    (conversationId: string, typing: boolean) => {
      if (sendTyping(conversationId, typing)) {
        return;
      }
      const now = Date.now();
      if (!typing || now - lastRestTypingAtRef.current >= 1400) {
        lastRestTypingAtRef.current = now;
        void sendTypingSignal(conversationId, typing).catch(() => {});
      }
    },
    [sendTyping]
  );

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!activeId) return;
    const isTyping = value.trim().length > 0;
    emitTyping(activeId, isTyping);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTyping) {
      typingTimerRef.current = setTimeout(() => {
        emitTyping(activeId, false);
      }, 1500);
    }
  };

  const handleReplySelect = useCallback((msg: MessageViewDto) => {
    setReplyingTo(msg);
    setTimeout(() => composerInputRef.current?.focus(), 0);
  }, []);

  const handleJumpToMessage = useCallback((messageId: string) => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(messageId)
        : messageId.replace(/"/g, '\\"');
    const target = container.querySelector<HTMLElement>(
      `[data-message-id="${escapedId}"]`
    );
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(messageId);
    setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1600);
  }, []);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || !activeId || !canSendInThread) return;
    const replyTarget = replyingTo;
    const replyToMessageId = replyTarget?.id ?? null;

    setDraft("");
    setReplyingTo(null);
    justSentRef.current = true;
    setShowScrollToBottom(false);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    emitTyping(activeId, false);

    if (currentUser?.id) {
      appendLiveMessage({
        id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        conversationId: activeId,
        senderId: currentUser.id,
        body: trimmed,
        status: "SENT",
        deliveredAt: null,
        readAt: null,
        createdAt: new Date().toISOString(),
        reactions: [],
        messageType: "TEXT",
        poll: null,
        sticker: null,
        attachment: null,
        location: null,
        deleted: false,
        replyTo: replyTarget
          ? {
              messageId: replyTarget.id,
              senderId: replyTarget.senderId,
              body: replyTarget.body,
            }
          : null,
      });
    }

    const sentViaWs = sendStompMessage(activeId, trimmed, replyToMessageId);
    if (!sentViaWs) {
      restSendMutation.mutate({
        convId: activeId,
        body: trimmed,
        replyToMessageId,
      });
    }
    composerInputRef.current?.focus();
  };

  // ── Visual viewport / keyboard tracking ─────────────────────────────────
  // On mobile, when the software keyboard opens the visual viewport shrinks.
  // We track that offset and apply it as a CSS var so the composer always
  // stays just above the keyboard and the thread header never scrolls away.
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const updateKeyboardOffset = () => {
      const keyboardHeight = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop
      );
      chatContainerRef.current?.style.setProperty(
        "--keyboard-height",
        `${keyboardHeight}px`
      );
    };

    viewport.addEventListener("resize", updateKeyboardOffset);
    viewport.addEventListener("scroll", updateKeyboardOffset);
    updateKeyboardOffset();

    return () => {
      viewport.removeEventListener("resize", updateKeyboardOffset);
      viewport.removeEventListener("scroll", updateKeyboardOffset);
    };
  }, []);

  if (authLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-[var(--foreground)]">Chats</h1>
        <EmptyState
          icon={MessageCircle}
          badge="Sign In Required"
          title="Real-time 1-to-1 messaging"
          description="Sign in to start private conversations with friends and people you connect with."
          action={
            <Link href="/login" className={buttonVariants({ variant: "primary" })}>
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div
      ref={chatContainerRef}
      className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4"
      style={{ paddingBottom: "var(--keyboard-height, 0px)" }}
    >
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 md:grid-cols-[320px_1fr]">
        {/* Conversation List */}
        <Card
          className={cn(
            "flex min-h-0 flex-col gap-3 overflow-hidden p-3",
            effectiveSelectedId ? "hidden md:flex" : "flex"
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-[var(--foreground)]">Chats</h1>
              <span
                aria-label={connected ? "Connected" : "Offline"}
                title={connected ? "Connected" : "Reconnecting…"}
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  connected ? "bg-emerald-500" : "bg-slate-400"
                )}
              />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setGroupModalOpen(true)}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              New Group
            </Button>
          </div>

          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="h-9 rounded-full border-transparent bg-[var(--surface-muted)] pl-9 text-xs"
            />
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-1 rounded-full bg-[var(--surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setInboxTab("chats")}
              data-testid="inbox-tab-chats"
              className={cn(
                "rounded-full px-2.5 py-1.5 text-xs font-semibold transition",
                inboxTab === "chats"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-2xs"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              Chats
            </button>
            <button
              type="button"
              onClick={() => setInboxTab("requests")}
              data-testid="inbox-tab-requests"
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition",
                inboxTab === "requests"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-2xs"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              <span>Requests</span>
              {incomingRequests.length > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--surface)] px-1 text-[10px] font-bold text-[var(--foreground)]">
                  {incomingRequests.length}
                </span>
              )}
            </button>
          </div>

          {conversationsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title={
                inboxTab === "requests"
                  ? "No message requests"
                  : "No conversations yet"
              }
              description={
                inboxTab === "requests"
                  ? "Incoming messages from people not in your friends list appear here."
                  : "Start a chat with someone from Discover or Friends."
              }
            />
          ) : (
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain">
              {filteredConversations.map((conv) => {
                const selected = conv.id === activeId;
                const peerStoryIdx = trayIndexByUserId.get(conv.peer.userId) ?? -1;
                const hasPeerStory = peerStoryIdx >= 0;
                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectConversation(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectConversation(conv.id);
                      }
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2.5 text-left transition",
                      selected
                        ? "bg-[var(--surface-muted)] text-[var(--foreground)]"
                        : "hover:bg-[var(--surface-muted)]/60"
                    )}
                  >
                    <div className="relative shrink-0">
                      {conv.type === "GROUP" ? (
                        <GroupAvatar
                          avatarUrl={conv.avatarUrl ?? conv.peer.avatarUrl}
                          title={conv.title || conv.peer.displayName}
                          className="h-11 w-11"
                        />
                      ) : hasPeerStory ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStoryViewerIdx(peerStoryIdx);
                          }}
                          aria-label={`View ${conv.peer.displayName}'s story`}
                          className="rounded-full p-[2px] ring-2 ring-[var(--foreground)] transition active:scale-95"
                        >
                          <Avatar
                            src={conv.peer.avatarUrl}
                            name={conv.peer.displayName}
                            gender={conv.peer.gender}
                            className="h-11 w-11 ring-1 ring-[var(--surface)]"
                          />
                        </button>
                      ) : (
                        <Avatar
                          src={conv.peer.avatarUrl}
                          name={conv.peer.displayName}
                          gender={conv.peer.gender}
                          className="h-11 w-11 ring-0"
                        />
                      )}
                      {conv.peer.online && conv.type !== "GROUP" && (
                        <span
                          aria-label="Online"
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-sm font-semibold">
                            {conv.type === "GROUP"
                              ? conv.title || conv.peer.displayName
                              : conv.peer.displayName}
                          </p>
                          {conv.type === "GROUP" && (
                            <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                              {conv.memberCount} members
                            </Badge>
                          )}
                          {conv.requestStatus === "PENDING" && (
                            <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                              Request
                            </Badge>
                          )}
                          {conv.requestStatus === "REJECTED" && (
                            <Badge variant="warning" className="px-1.5 py-0 text-[9px]">
                              Declined
                            </Badge>
                          )}
                        </div>
                        {conv.lastMessageAt && (
                          <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">
                            {formatShortTime(conv.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        {typingByConv[conv.id] ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)]">
                            <span>typing</span>
                            <TypingDots size="sm" />
                          </span>
                        ) : (
                          <p className="truncate text-xs text-[var(--muted-foreground)]">
                            {conv.lastMessagePreview || "Say hello!"}
                          </p>
                        )}
                        {conv.unreadCount > 0 && (
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[10px] font-bold text-[var(--primary-foreground)]">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Thread Panel */}
        <Card
          className={cn(
            "flex min-h-0 flex-col overflow-hidden p-0",
            !effectiveSelectedId ? "hidden md:flex" : "flex"
          )}
        >
          {!activeConversation ? (
            effectiveSelectedId &&
            (conversationsQuery.isLoading || conversationsQuery.isFetching) ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <DoodleLoader label="Opening chat..." />
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  icon={MessageCircle}
                  title="Select a conversation"
                  description="Choose an existing conversation on the left or click New Chat to message a friend."
                />
              </div>
            )
          ) : (
            <>
              {/* Thread Header — sticky so keyboard never pushes it off screen */}
              <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)]/80 bg-[var(--surface)] px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => selectConversation(null)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] md:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  {(() => {
                    if (activeConversation.type === "GROUP") {
                      return (
                        <button
                          type="button"
                          onClick={() => setGroupInfoOpen(true)}
                          className="flex min-w-0 items-center gap-2.5 rounded-2xl pr-2 text-left transition hover:opacity-85"
                        >
                          <GroupAvatar
                            avatarUrl={
                              activeConversation.avatarUrl ?? activeConversation.peer.avatarUrl
                            }
                            title={
                              activeConversation.title || activeConversation.peer.displayName
                            }
                            className="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[var(--foreground)]">
                              {activeConversation.title || activeConversation.peer.displayName}
                            </p>
                            <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                              {activeConversation.memberCount}{" "}
                              {activeConversation.memberCount === 1 ? "member" : "members"} •
                              Tap to view members & settings
                            </p>
                          </div>
                        </button>
                      );
                    }
                    const headerStoryIdx =
                      trayIndexByUserId.get(activeConversation.peer.userId) ?? -1;
                    const hasHeaderStory = headerStoryIdx >= 0;
                    return (
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="relative shrink-0">
                          {hasHeaderStory ? (
                            <button
                              type="button"
                              onClick={() => setStoryViewerIdx(headerStoryIdx)}
                              aria-label={`View ${activeConversation.peer.displayName}'s story`}
                              className="rounded-full p-[2px] ring-2 ring-[var(--foreground)] transition active:scale-95"
                            >
                              <Avatar
                                src={activeConversation.peer.avatarUrl}
                                name={activeConversation.peer.displayName}
                                gender={activeConversation.peer.gender}
                                className="h-10 w-10 text-xs ring-1 ring-[var(--surface)]"
                              />
                            </button>
                          ) : (
                            <Link href={userProfileHref(activeConversation.peer.userId)}>
                              <Avatar
                                src={activeConversation.peer.avatarUrl}
                                name={activeConversation.peer.displayName}
                                gender={activeConversation.peer.gender}
                                className="h-10 w-10 text-xs ring-0"
                              />
                            </Link>
                          )}
                          {activeConversation.peer.online && (
                            <span
                              aria-label="Online"
                              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]"
                            />
                          )}
                        </div>
                        <Link
                          href={userProfileHref(activeConversation.peer.userId)}
                          className="min-w-0"
                        >
                          <p className="truncate text-sm font-bold text-[var(--foreground)]">
                            {activeConversation.peer.displayName}
                          </p>
                          {peerTyping ? (
                            <p className="text-[11px] text-[var(--muted-foreground)]">
                              <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground)]">
                                <span>typing</span>
                                <TypingDots size="sm" />
                              </span>
                            </p>
                          ) : activeConversation.peer.online ? (
                            <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              Active now
                            </p>
                          ) : hasHeaderStory ? (
                            <p className="text-[11px] font-medium text-[var(--muted-foreground)]">
                              Tap avatar to view story
                            </p>
                          ) : null}
                        </Link>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {activeConversation.type === "GROUP" && (
                    <button
                      type="button"
                      onClick={() => setGroupInfoOpen(true)}
                      aria-label="Group info and members"
                      title="Group info & members"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                    >
                      <Info className="h-4 w-4" />
                    </button>
                  )}
                  {canCallActivePeer && (
                    <>
                      <button
                        type="button"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                        aria-label="Start audio call"
                        title="Audio call"
                        onClick={() =>
                          void startCall({
                            conversationId: activeConversation.id,
                            peer: activeConversation.peer,
                            mediaType: "AUDIO",
                          })
                        }
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                        aria-label="Start video call"
                        title="Video call"
                        onClick={() =>
                          void startCall({
                            conversationId: activeConversation.id,
                            peer: activeConversation.peer,
                            mediaType: "VIDEO",
                          })
                        }
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Messages */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div
                  ref={messagesContainerRef}
                  onScroll={handleMessagesScroll}
                  className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain bg-[var(--background)] p-4"
                >
                  {messagesQuery.hasNextPage && (
                    <div className="flex justify-center pb-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={messagesQuery.isFetchingNextPage}
                        onClick={handleLoadOlder}
                      >
                        {messagesQuery.isFetchingNextPage ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Loading older messages...
                          </>
                        ) : (
                          "Load older messages"
                        )}
                      </Button>
                    </div>
                  )}

                  {messagesQuery.isLoading && combinedMessages.length === 0 ? (
                    <div className="my-auto flex flex-col items-center justify-center gap-2 py-8 text-xs text-[var(--muted-foreground)]">
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                      Loading messages...
                    </div>
                  ) : combinedMessages.length === 0 ? (
                    <p className="my-auto text-center text-xs text-[var(--muted-foreground)]">
                      No messages yet. Send a message below to start chatting.
                    </p>
                  ) : (
                    <>
                      {combinedMessages.map((msg) => {
                        const isGroupConv = activeConversation.type === "GROUP";
                        const canDeleteThis =
                          !msg.id.startsWith("temp-") &&
                          !msg.deleted &&
                          msg.messageType !== "DELETED" &&
                          (isGroupConv
                            ? (activeConversation.manageMode ?? "ADMIN_ONLY") === "ADMIN_ONLY"
                              ? activeConversation.viewerRole === "ADMIN"
                              : true
                            : msg.senderId === currentUser?.id);
                        return (
                          <ChatMessageBubble
                            key={msg.id}
                            msg={msg}
                            isMine={msg.senderId === currentUser?.id}
                            isGroup={isGroupConv}
                            currentUserId={currentUser?.id}
                            peerDisplayName={
                              msg.senderDisplayName || activeConversation.peer.displayName
                            }
                            highlighted={highlightedMsgId === msg.id}
                            canDelete={canDeleteThis}
                            onReply={handleReplySelect}
                            onReact={(messageId, emoji) => {
                              if (!activeId) return;
                              reactMessageMutation.mutate({
                                convId: activeId,
                                messageId,
                                emoji,
                              });
                            }}
                            onDelete={(messageId) => {
                              if (!activeId) return;
                              deleteMessageMutation.mutate({
                                convId: activeId,
                                messageId,
                              });
                            }}
                            onVotePoll={(pollId, optionId) => {
                              if (!activeId) return;
                              votePollMutation.mutate({
                                convId: activeId,
                                pollId,
                                optionId,
                              });
                            }}
                            onOpenViewOnce={(messageId) => {
                              if (!activeId) return;
                              openViewOnceMutation.mutate({
                                convId: activeId,
                                messageId,
                              });
                            }}
                            onOpenLiveMap={(messageId) => {
                              setTrackedLocationMsgId(messageId);
                            }}
                            onStopLocation={(messageId) => {
                              if (!activeId) return;
                              updateLocationMutation.mutate({
                                convId: activeId,
                                messageId,
                                payload: { stopSharing: true },
                              });
                            }}
                            onJumpToMessage={handleJumpToMessage}
                          />
                        );
                      })}
                      {activeCallHistory.map((entry) => (
                        <CallHistoryBubble
                          key={entry.callId}
                          entry={entry}
                          isMine={entry.initiatedByMe}
                        />
                      ))}
                    </>
                  )}

                  {peerTyping && (
                    <div
                      aria-label={`${activeConversation.peer.displayName} is typing`}
                      className="flex items-start"
                    >
                      <div className="inline-flex items-center rounded-2xl rounded-bl-sm border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 shadow-2xs">
                        <TypingDots size="md" />
                      </div>
                    </div>
                  )}
                </div>

                {showScrollToBottom && combinedMessages.length > 0 && (
                  <button
                    type="button"
                    aria-label="Scroll to newest messages"
                    onClick={() => scrollToNewest("smooth")}
                    className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-medium text-[var(--foreground)] shadow-md backdrop-blur transition hover:bg-[var(--surface-muted)]"
                  >
                    <ArrowDown className="h-3.5 w-3.5 text-[var(--primary)]" />
                    Newest
                  </button>
                )}
              </div>

              {/* Composer or Message Request Gate */}
              <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)]">
                {isIncomingPendingRequest ? (
                  <div
                    data-testid="message-request-banner"
                    className="flex flex-col gap-3 bg-[var(--surface-muted)]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--foreground)]">
                        Message request from {activeConversation.peer.displayName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                        Accept messaging to continue chatting without adding as a friend, or reject to decline.
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="reject-message-request-btn"
                        disabled={
                          acceptRequestMutation.isPending ||
                          rejectRequestMutation.isPending
                        }
                        onClick={() =>
                          rejectRequestMutation.mutate(activeConversation.id)
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        data-testid="accept-message-request-btn"
                        disabled={
                          acceptRequestMutation.isPending ||
                          rejectRequestMutation.isPending
                        }
                        onClick={() =>
                          acceptRequestMutation.mutate(activeConversation.id)
                        }
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept Messaging
                      </Button>
                    </div>
                  </div>
                ) : isRejectedRequest ? (
                  <div
                    data-testid="message-request-declined-banner"
                    className="px-4 py-3 text-center text-xs text-[var(--muted-foreground)]"
                  >
                    Your message request was declined.
                  </div>
                ) : isInitiatorLimitReached ? (
                  <div
                    data-testid="message-request-limit-banner"
                    className="px-4 py-3 text-center text-xs text-[var(--muted-foreground)]"
                  >
                    1 intro message sent — waiting for{" "}
                    <strong className="text-[var(--foreground)]">
                      {activeConversation.peer.displayName}
                    </strong>{" "}
                    to accept messaging before you can send more.
                  </div>
                ) : (
                  <>
                    {isOutgoingPendingRequest && (
                      <div className="border-b border-[var(--border)]/70 bg-[var(--surface-muted)]/50 px-3.5 py-1.5 text-[11px] text-[var(--muted-foreground)]">
                        You aren&apos;t friends yet — you can send{" "}
                        <strong className="text-[var(--foreground)]">
                          1 message
                        </strong>{" "}
                        as a request. Once they accept, you can chat freely.
                      </div>
                    )}
                    {replyingTo && (
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)]/70 bg-[var(--surface-muted)]/60 px-3.5 py-2">
                        <div className="min-w-0 flex-1 border-l-2 border-[var(--primary)] pl-2.5">
                          <p className="text-[11px] font-semibold text-[var(--primary)]">
                            Replying to{" "}
                            {replyingTo.senderId === currentUser?.id
                              ? "Yourself"
                              : activeConversation.peer.displayName}
                          </p>
                          <p className="truncate text-xs text-[var(--muted-foreground)]">
                            {replyingTo.messageType === "DOODLE" ||
                            Boolean(parseDoodlePayload(replyingTo.body))
                              ? "Doodle sketch"
                              : replyingTo.body}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Cancel reply"
                          onClick={() => setReplyingTo(null)}
                          className="shrink-0 rounded-full p-1 text-[var(--muted-foreground)] transition hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <StickerPickerPanel
                      open={stickerPickerOpen}
                      onClose={() => setStickerPickerOpen(false)}
                      onSelect={(payload) => {
                        if (!activeId || sendStickerMutation.isPending) return;
                        sendStickerMutation.mutate({ convId: activeId, payload });
                      }}
                    />

                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          if (file.size >= MAX_CHAT_ATTACHMENT_BYTES) {
                            pushToast({
                              title: "Photo too large",
                              description: "Photos must be smaller than 5 MB.",
                              variant: "warning",
                            });
                          } else {
                            setPendingPhotoFile(file);
                          }
                        }
                        e.target.value = "";
                      }}
                    />

                    <input
                      ref={documentInputRef}
                      type="file"
                      accept=".pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file && activeId) {
                          if (file.size >= MAX_CHAT_ATTACHMENT_BYTES) {
                            pushToast({
                              title: "Document too large",
                              description: "Documents must be smaller than 5 MB.",
                              variant: "warning",
                            });
                          } else {
                            sendAttachmentMutation.mutate({
                              convId: activeId,
                              file,
                              imageOnly: false,
                              viewOnce: false,
                            });
                          }
                        }
                        e.target.value = "";
                      }}
                    />

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSend();
                      }}
                      className="relative flex items-center gap-2 p-3"
                    >
                      {plusMenuOpen && (
                        <>
                          <div
                            aria-hidden="true"
                            onClick={() => setPlusMenuOpen(false)}
                            className="fixed inset-0 z-20"
                          />
                          <div className="absolute bottom-full right-3 z-30 mb-2 grid w-64 grid-cols-3 gap-2 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-2xl">
                            <button
                              type="button"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                setPollModalOpen(true);
                              }}
                              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-500/15 text-violet-500">
                                <BarChart3 className="h-5 w-5" />
                              </span>
                              <span>Poll</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                galleryInputRef.current?.click();
                              }}
                              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500/15 text-sky-500">
                                <ImageIcon className="h-5 w-5" />
                              </span>
                              <span>Photos</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                setCameraModalOpen(true);
                              }}
                              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
                                <Camera className="h-5 w-5" />
                              </span>
                              <span>Camera</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                setLocationModalOpen(true);
                              }}
                              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                                <MapPin className="h-5 w-5" />
                              </span>
                              <span>Location</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                documentInputRef.current?.click();
                              }}
                              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
                                <FileText className="h-5 w-5" />
                              </span>
                              <span>Document</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                setDoodleModalOpen(true);
                              }}
                              className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-fuchsia-500/15 text-fuchsia-500">
                                <PenTool className="h-5 w-5" />
                              </span>
                              <span>Doodle</span>
                            </button>
                          </div>
                        </>
                      )}

                      <div className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-full bg-[var(--surface-muted)] pl-4 pr-1.5 focus-within:ring-2 focus-within:ring-[var(--primary)]/40">
                        <input
                          ref={composerInputRef}
                          value={draft}
                          onChange={(e) => handleDraftChange(e.target.value)}
                          onBlur={() => {
                            if (activeId) emitTyping(activeId, false);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Escape" && replyingTo) {
                              setReplyingTo(null);
                            }
                          }}
                          placeholder={
                            replyingTo
                              ? "Write a reply..."
                              : isOutgoingPendingRequest
                                ? "Write your 1st message request..."
                                : "Write a message..."
                          }
                          maxLength={2000}
                          className="h-full min-w-0 flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            setPlusMenuOpen(false);
                            setStickerPickerOpen((prev) => !prev);
                          }}
                          aria-label="Open stickers"
                          title="Stickers"
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition",
                            stickerPickerOpen
                              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "text-[var(--muted-foreground)] hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
                          )}
                        >
                          <Sticker className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setStickerPickerOpen(false);
                            setPlusMenuOpen((prev) => !prev);
                          }}
                          aria-label="Open attachment options"
                          title="Poll, Photos, Camera, Location, Documents"
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition",
                            plusMenuOpen
                              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "text-[var(--muted-foreground)] hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
                          )}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <Button
                        type="submit"
                        size="icon"
                        disabled={!draft.trim() || restSendMutation.isPending}
                        aria-label="Send message"
                        className="h-10 w-10 shrink-0 rounded-full p-0"
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      <Modal
        open={groupModalOpen}
        onClose={() => {
          setGroupModalOpen(false);
          setShowCreateGroupAvatars(false);
        }}
        title="Create Group with Friends"
        description="Name your group, set a group profile & controls, and add friends."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (groupName.trim().length < 2 || selectedFriendIds.length === 0) return;
            createGroupMutation.mutate();
          }}
          className="space-y-4"
        >
          {/* Optional Group Profile Photo / Avatar */}
          <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3">
            <GroupAvatar
              avatarUrl={
                groupAvatarPreview ||
                (groupAvatarPresetId ? `toon:${groupAvatarPresetId.toLowerCase()}` : null)
              }
              title={groupName.trim() || "Friends Group"}
              className="h-16 w-16"
              iconClassName="h-6 w-6"
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <input
                ref={groupPhotoInputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (groupAvatarPreview) URL.revokeObjectURL(groupAvatarPreview);
                    setGroupAvatarFile(file);
                    setGroupAvatarPreview(URL.createObjectURL(file));
                    setGroupAvatarPresetId(null);
                  }
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => groupPhotoInputRef.current?.click()}
                className="h-7 rounded-full px-3 text-xs"
              >
                <Camera className="h-3.5 w-3.5" />
                Upload Photo
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowCreateGroupAvatars((prev) => !prev)}
                className="h-7 rounded-full px-3 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {showCreateGroupAvatars ? "Hide Avatars" : "Choose Avatar"}
              </Button>
            </div>
            {showCreateGroupAvatars && (
              <div className="w-full pt-1">
                <ToonAvatarPicker
                  selectedAvatarUrl={
                    groupAvatarPresetId ? `toon:${groupAvatarPresetId.toLowerCase()}` : null
                  }
                  onSelectPreset={(presetId) => {
                    if (groupAvatarPreview) URL.revokeObjectURL(groupAvatarPreview);
                    setGroupAvatarPreview(null);
                    setGroupAvatarFile(null);
                    setGroupAvatarPresetId(presetId);
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              Group Name
            </label>
            <Input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Weekend Coffee Crew"
              minLength={2}
              maxLength={80}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--foreground)]">
              Group Controls
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGroupManageMode("ADMIN_ONLY")}
                className={cn(
                  "flex flex-col items-start rounded-2xl border p-2.5 text-left transition",
                  groupManageMode === "ADMIN_ONLY"
                    ? "border-[var(--primary)] bg-[var(--primary)]/10"
                    : "border-[var(--border)] hover:bg-[var(--surface-muted)]/60"
                )}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                  <ShieldAlert className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Admin only
                </span>
                <span className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
                  Only admins manage group & members
                </span>
              </button>
              <button
                type="button"
                onClick={() => setGroupManageMode("ANYONE")}
                className={cn(
                  "flex flex-col items-start rounded-2xl border p-2.5 text-left transition",
                  groupManageMode === "ANYONE"
                    ? "border-[var(--primary)] bg-[var(--primary)]/10"
                    : "border-[var(--border)] hover:bg-[var(--surface-muted)]/60"
                )}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                  <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Anyone
                </span>
                <span className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
                  Any member can edit or manage
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--foreground)]">
                Select Friends ({selectedFriendIds.length})
              </span>
            </div>
            <Input
              value={friendSearch}
              onChange={(e) => setFriendSearch(e.target.value)}
              placeholder="Search your friends..."
              className="h-9 text-xs"
            />
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {(friendsQuery.data ?? [])
                .filter((f) => {
                  const q = friendSearch.trim().toLowerCase();
                  return !q || f.displayName.toLowerCase().includes(q);
                })
                .map((friend) => {
                  const checked = selectedFriendIds.includes(friend.userId);
                  return (
                    <button
                      key={friend.userId}
                      type="button"
                      onClick={() =>
                        setSelectedFriendIds((prev) =>
                          prev.includes(friend.userId)
                            ? prev.filter((id) => id !== friend.userId)
                            : [...prev, friend.userId]
                        )
                      }
                      className={cn(
                        "flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left transition",
                        checked
                          ? "border-[var(--primary)] bg-[var(--surface-muted)]"
                          : "border-[var(--border)] hover:bg-[var(--surface-muted)]/60"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          src={friend.avatarUrl}
                          name={friend.displayName}
                          gender={friend.gender}
                          className="h-9 w-9 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--foreground)]">
                            {friend.displayName}
                          </p>
                          {friend.city && (
                            <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                              {friend.city}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition",
                          checked
                            ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "border-[var(--border)]"
                        )}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              {(friendsQuery.data ?? []).length === 0 && (
                <p className="py-4 text-center text-xs text-[var(--muted-foreground)]">
                  Add friends first to start a group chat.
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setGroupModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                groupName.trim().length < 2 ||
                selectedFriendIds.length === 0 ||
                createGroupMutation.isPending
              }
            >
              {createGroupMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              Create Group
            </Button>
          </div>
        </form>
      </Modal>

      {activeConversation && activeConversation.type === "GROUP" && (
        <GroupInfoModal
          key={`${activeConversation.id}:${groupInfoOpen ? "open" : "closed"}`}
          open={groupInfoOpen}
          onClose={() => setGroupInfoOpen(false)}
          conversation={activeConversation}
          currentUserId={currentUser?.id}
          friends={friendsQuery.data ?? []}
          onUpdated={applyUpdatedConversation}
          onLeftGroup={() => {
            selectConversation(null);
            void queryClient.invalidateQueries({ queryKey: ["conversations"] });
          }}
        />
      )}

      {activeId && (
        <>
          <PollComposerModal
            open={pollModalOpen}
            conversationId={activeId}
            onClose={() => setPollModalOpen(false)}
            onCreated={(createdMsg) => {
              justSentRef.current = true;
              appendLiveMessage(createdMsg);
              void queryClient.invalidateQueries({ queryKey: ["conversations"] });
            }}
          />

          <PhotoSendModal
            file={pendingPhotoFile}
            sending={sendAttachmentMutation.isPending}
            onClose={() => setPendingPhotoFile(null)}
            onSend={({ file, viewOnce, caption }) =>
              sendAttachmentMutation.mutate({
                convId: activeId,
                file,
                imageOnly: true,
                viewOnce,
                caption,
              })
            }
          />

          <CameraCaptureModal
            open={cameraModalOpen}
            sending={sendAttachmentMutation.isPending}
            onClose={() => setCameraModalOpen(false)}
            onSend={({ file, viewOnce, caption }) =>
              sendAttachmentMutation.mutate({
                convId: activeId,
                file,
                imageOnly: true,
                viewOnce,
                caption,
              })
            }
          />

          <LiveLocationModal
            open={locationModalOpen}
            sending={shareLocationMutation.isPending}
            onClose={() => setLocationModalOpen(false)}
            onShare={(payload) =>
              shareLocationMutation.mutate({
                convId: activeId,
                payload,
              })
            }
          />

          <LiveLocationMapModal
            key={trackedLocationMsg?.id ?? "closed"}
            open={Boolean(trackedLocationMsg?.location)}
            location={trackedLocationMsg?.location ?? null}
            senderName={
              trackedLocationMsg?.senderDisplayName ??
              activeConversation?.peer.displayName ??
              "Friend"
            }
            senderAvatarUrl={
              trackedLocationMsg?.senderAvatarUrl ??
              activeConversation?.peer.avatarUrl
            }
            senderGender={activeConversation?.peer.gender}
            isMine={trackedLocationMsg?.senderId === currentUser?.id}
            onClose={() => setTrackedLocationMsgId(null)}
          />

          <DoodleCanvasModal
            open={doodleModalOpen}
            recipientName={
              activeConversation?.type === "GROUP"
                ? activeConversation.title
                : activeConversation?.peer.displayName
            }
            sending={sendDoodleMutation.isPending}
            onClose={() => setDoodleModalOpen(false)}
            onSend={(doodlePayload) =>
              sendDoodleMutation.mutate({
                convId: activeId,
                doodlePayload,
              })
            }
          />
        </>
      )}

      <ViewOncePhotoModal
        open={Boolean(viewOnceViewer)}
        dataUrl={viewOnceViewer?.dataUrl ?? null}
        senderName={viewOnceViewer?.senderName}
        onClose={() => setViewOnceViewer(null)}
      />

      {storyViewerIdx !== null && (
        <StoryViewerModal
          trays={storyTrays}
          initialTrayIndex={storyViewerIdx}
          currentUserId={currentUser?.id}
          onClose={() => setStoryViewerIdx(null)}
        />
      )}
    </div>
  );
}

export default function ChatsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <ChatsWorkspace />
    </Suspense>
  );
}
