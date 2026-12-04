"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
  Check,
  CheckCheck,
  Flag,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Video,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { ReportModal } from "@/components/safety/report-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { useChatStomp } from "@/hooks/use-chat-stomp";
import { ApiError, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { startCall } from "@/lib/webrtc-call";
import {
  acceptMessageRequest,
  fetchConversationMessages,
  fetchConversations,
  markConversationRead,
  rejectMessageRequest,
  sendRestMessage,
  sendTypingSignal,
  startOrGetConversation,
  type ChatErrorEventDto,
  type ChatStreamEventDto,
  type MessagePageResponseDto,
  type MessageViewDto,
} from "@/services/chat";
import { fetchFriends } from "@/services/friendship";
import { blockUser } from "@/services/safety";
import { useUiStore } from "@/store/ui-store";

function formatShortTime(iso?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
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

function ChatMessageBubble({
  msg,
  isMine,
  peerDisplayName,
  highlighted,
  onReply,
  onJumpToMessage,
}: {
  msg: MessageViewDto;
  isMine: boolean;
  peerDisplayName: string;
  highlighted: boolean;
  onReply: (msg: MessageViewDto) => void;
  onJumpToMessage: (messageId: string) => void;
}) {
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const offsetXRef = useRef(0);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const canReply = !msg.id.startsWith("temp-");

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
        <div
          className={cn(
            "min-w-0 rounded-2xl px-3.5 py-2 text-sm shadow-2xs transition",
            isMine
              ? "rounded-br-sm bg-[var(--primary)] text-white"
              : "rounded-bl-sm border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]",
            highlighted && "ring-2 ring-amber-400 ring-offset-2"
          )}
        >
          {msg.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage(msg.replyTo!.messageId)}
              className={cn(
                "mb-1.5 block w-full rounded-xl border-l-2 px-2.5 py-1.5 text-left text-xs transition",
                isMine
                  ? "border-white/75 bg-white/15 text-white/95 hover:bg-white/25"
                  : "border-[var(--primary)] bg-[var(--surface-muted)]/60 text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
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
          <p className="whitespace-pre-wrap break-words">{msg.body}</p>
        </div>

        {canReply && (
          <button
            type="button"
            aria-label="Reply to message"
            onClick={() => onReply(msg)}
            className="shrink-0 rounded-full p-1.5 text-[var(--muted-foreground)] opacity-70 transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)] focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Reply className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-1 flex items-center gap-1 text-[10px] text-[var(--muted-foreground)]">
        <span>{formatShortTime(msg.createdAt)}</span>
        {isMine &&
          (msg.status === "READ" ? (
            <CheckCheck className="h-3 w-3 text-[var(--primary)]" />
          ) : msg.status === "DELIVERED" ? (
            <CheckCheck className="h-3 w-3" />
          ) : (
            <Check className="h-3 w-3" />
          ))}
      </div>
    </div>
  );
}

function ChatsWorkspace() {
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversationId");
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const setChatThreadOpen = useUiStore((state) => state.setChatThreadOpen);
  const setActiveChatConversationId = useUiStore(
    (state) => state.setActiveChatConversationId
  );

  const { data: currentUser, isLoading: authLoading } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);

  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    initialConversationId
  );
  const [inboxTab, setInboxTab] = useState<"chats" | "requests">("chats");
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [liveMessagesByConv, setLiveMessagesByConv] = useState<
    Record<string, MessageViewDto[]>
  >({});
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [reportUserOpen, setReportUserOpen] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<MessageViewDto | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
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

  const effectiveSelectedId = selectedConvId ?? initialConversationId;

  useEffect(() => {
    setChatThreadOpen(Boolean(effectiveSelectedId));
    return () => setChatThreadOpen(false);
  }, [effectiveSelectedId, setChatThreadOpen]);

  useEffect(() => {
    const expiryTimers = typingExpiryTimersRef.current;
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      Object.values(expiryTimers).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const selectConversation = useCallback((convId: string | null) => {
    setSelectedConvId(convId);
    setReplyingTo(null);
    setShowScrollToBottom(false);
    isNearBottomRef.current = true;
    prependAnchorRef.current = null;
  }, []);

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
      return list.find((c) => c.id === effectiveSelectedId) ?? list[0];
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
    activeConversation && friendIds.has(activeConversation.peer.userId)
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
      pushToast({
        title: "Message not sent",
        description: errEvent.message || "Please try again.",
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

  const startConversationMutation = useMutation({
    mutationFn: startOrGetConversation,
    onSuccess: async (summary) => {
      setNewChatOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      selectConversation(summary.id);
    },
    onError: (err) => {
      pushToast({
        title: "Cannot start chat",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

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

  const blockPeerMutation = useMutation({
    mutationFn: (peerId: string) => blockUser(peerId),
    onSuccess: async () => {
      setConfirmBlockOpen(false);
      selectConversation(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["friends"] }),
        queryClient.invalidateQueries({ queryKey: ["nearby-cards"] }),
        queryClient.invalidateQueries({ queryKey: ["social-feed"] }),
        queryClient.invalidateQueries({ queryKey: ["blocked-users"] }),
      ]);
      pushToast({ title: "User blocked", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not block user",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const peerTyping = activeId ? Boolean(typingByConv[activeId]) : false;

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
        c.requestStatus === "PENDING" &&
        Boolean(c.requestedByUserId) &&
        c.requestedByUserId !== currentUser?.id
    );
  }, [conversationsQuery.data, currentUser?.id]);

  const primaryConversations = useMemo(() => {
    return (conversationsQuery.data ?? []).filter(
      (c) =>
        !(
          c.requestStatus === "PENDING" &&
          Boolean(c.requestedByUserId) &&
          c.requestedByUserId !== currentUser?.id
        )
    );
  }, [conversationsQuery.data, currentUser?.id]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items =
      inboxTab === "requests" ? incomingRequests : primaryConversations;
    if (!q) return items;
    return items.filter(
      (c) =>
        c.peer.displayName.toLowerCase().includes(q) ||
        (c.lastMessagePreview?.toLowerCase().includes(q) ?? false)
    );
  }, [inboxTab, incomingRequests, primaryConversations, searchQuery]);

  const activeRequestStatus = activeConversation?.requestStatus ?? "ACCEPTED";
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
    <div className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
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
              <Badge variant={connected ? "success" : "neutral"} className="px-2 py-0.5 text-[10px]">
                {connected ? (
                  <>
                    <Wifi className="h-3 w-3" />
                    Live
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3" />
                    REST
                  </>
                )}
              </Badge>
            </div>
            <Button type="button" size="sm" onClick={() => setNewChatOpen(true)}>
              <MessageSquarePlus className="h-4 w-4" />
              New Chat
            </Button>
          </div>

          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="h-9 rounded-full pl-9 text-xs"
            />
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-1">
            <button
              type="button"
              onClick={() => setInboxTab("chats")}
              data-testid="inbox-tab-chats"
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                inboxTab === "chats"
                  ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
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
                "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                inboxTab === "requests"
                  ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              <span>Requests</span>
              {incomingRequests.length > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-bold text-white">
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
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectConversation(conv.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition",
                      selected
                        ? "bg-[var(--surface-muted)] text-[var(--foreground)]"
                        : "hover:bg-[var(--surface-muted)]/60"
                    )}
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={conv.peer.avatarUrl}
                        name={conv.peer.displayName}
                        className="h-11 w-11"
                      />
                      {conv.peer.online && (
                        <span
                          aria-label="Online"
                          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-sm font-semibold">
                            {conv.peer.displayName}
                          </p>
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
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[10px] font-bold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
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
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={MessageCircle}
                title="Select a conversation"
                description="Choose an existing conversation on the left or click New Chat to message a friend."
              />
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => selectConversation(null)}
                    className="shrink-0 rounded-full p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] md:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Link
                    href={userProfileHref(activeConversation.peer.userId)}
                    className="flex min-w-0 items-center gap-2.5"
                  >
                    <Avatar
                      src={activeConversation.peer.avatarUrl}
                      name={activeConversation.peer.displayName}
                      className="h-9 w-9 shrink-0 text-xs"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {activeConversation.peer.displayName}
                      </p>
                      <p className="text-[11px] text-[var(--muted-foreground)]">
                        {peerTyping ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--primary)]">
                            <span>typing</span>
                            <TypingDots size="sm" />
                          </span>
                        ) : activeConversation.peer.online ? (
                          "Online"
                        ) : (
                          "Offline"
                        )}
                      </p>
                    </div>
                  </Link>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {canCallActivePeer && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 w-9 rounded-xl p-0"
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
                        <Phone className="h-4 w-4 text-[var(--primary)]" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 w-9 rounded-xl p-0"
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
                        <Video className="h-4 w-4 text-[var(--primary)]" />
                      </Button>
                      <span
                        aria-hidden="true"
                        className="mx-0.5 h-5 w-px bg-[var(--border)]"
                      />
                    </>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 w-9 rounded-xl p-0"
                    aria-label="Block user"
                    onClick={() => setConfirmBlockOpen(true)}
                  >
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 w-9 rounded-xl p-0"
                    aria-label="Report user"
                    onClick={() => setReportUserOpen(true)}
                  >
                    <Flag className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Messages */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div
                  ref={messagesContainerRef}
                  onScroll={handleMessagesScroll}
                  className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain bg-[var(--surface-muted)]/25 p-4"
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
                    combinedMessages.map((msg) => (
                      <ChatMessageBubble
                        key={msg.id}
                        msg={msg}
                        isMine={msg.senderId === currentUser?.id}
                        peerDisplayName={activeConversation.peer.displayName}
                        highlighted={highlightedMsgId === msg.id}
                        onReply={handleReplySelect}
                        onJumpToMessage={handleJumpToMessage}
                      />
                    ))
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
                            {replyingTo.body}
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
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSend();
                      }}
                      className="flex items-center gap-2 p-3"
                    >
                      <Input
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
                              : "Write a message... (swipe right on any message to reply)"
                        }
                        maxLength={2000}
                        className="h-10 rounded-full"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!draft.trim() || restSendMutation.isPending}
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
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="Start a Conversation"
        description="Choose a friend to message directly."
      >
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {friendsQuery.isLoading ? (
            <Skeleton className="h-20" />
          ) : (friendsQuery.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Connect with people in Discover or Friends first to message them.
            </p>
          ) : (
            friendsQuery.data?.map((friend) => (
              <button
                key={friend.userId}
                type="button"
                disabled={startConversationMutation.isPending}
                onClick={() => startConversationMutation.mutate(friend.userId)}
                className="flex w-full items-center justify-between rounded-2xl border border-[var(--border)] p-3 text-left transition hover:bg-[var(--surface-muted)]"
              >
                <div className="flex items-center gap-3">
                  <Avatar
                    src={friend.avatarUrl}
                    name={friend.displayName}
                    className="h-9 w-9 text-xs"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {friend.displayName}
                    </p>
                    {friend.city && (
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {friend.city}
                      </p>
                    )}
                  </div>
                </div>
                <MessageCircle className="h-4 w-4 text-[var(--primary)]" />
              </button>
            ))
          )}
        </div>
      </Modal>

      {activeConversation && (
        <>
          <ReportModal
            open={reportUserOpen}
            onClose={() => setReportUserOpen(false)}
            targetType="USER"
            targetId={activeConversation.peer.userId}
            title={`Report ${activeConversation.peer.displayName}`}
          />

          <Modal
            open={confirmBlockOpen}
            onClose={() => setConfirmBlockOpen(false)}
            title={`Block ${activeConversation.peer.displayName}?`}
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
                disabled={blockPeerMutation.isPending}
                onClick={() =>
                  blockPeerMutation.mutate(activeConversation.peer.userId)
                }
              >
                Block User
              </Button>
            </div>
          </Modal>
        </>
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
