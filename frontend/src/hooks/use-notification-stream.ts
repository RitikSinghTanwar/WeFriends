"use client";

import { useEffect } from "react";
import { Client } from "@stomp/stompjs";
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import {
  ensureFreshAccessToken,
  userProfileHref,
} from "@/lib/api-client";
import {
  handleIncomingCallSignal,
  registerCallStompSender,
} from "@/lib/webrtc-call";
import {
  callSignalEventSchema,
  chatStreamEventSchema,
  getChatWebSocketUrl,
  markConversationDelivered,
  type ConversationSummaryDto,
  type MessagePageResponseDto,
} from "@/services/chat";
import {
  relationshipSyncEventSchema,
  type FriendRequestViewDto,
  type FriendSummaryDto,
} from "@/services/friendship";
import {
  notificationViewSchema,
  type NotificationPageResponseDto,
} from "@/services/notifications";
import { fetchActiveAvatarMakeoverMap } from "@/services/makeovers";
import { mysterySketchViewSchema } from "@/services/sketch-match";
import { useAvatarMakeoverStore } from "@/store/makeover-store";
import { useSketchMatchStore } from "@/store/sketch-match-store";
import { useUiStore } from "@/store/ui-store";

export function useNotificationStream(enabled: boolean, currentUserId?: string) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const setStompConnected = useUiStore((state) => state.setStompConnected);

  useEffect(() => {
    if (!enabled) {
      setStompConnected(false);
      return;
    }

    const invalidateRelationshipQueries = (includeSocialAndChats: boolean) => {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({
        queryKey: ["friend-requests-received"],
      });
      void queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] });
      void queryClient.invalidateQueries({ queryKey: ["people-directory"] });
      void queryClient.invalidateQueries({ queryKey: ["relationship-status"] });
      void queryClient.invalidateQueries({ queryKey: ["public-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["mutual-friends"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-map"] });
      if (includeSocialAndChats) {
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void queryClient.invalidateQueries({ queryKey: ["social-feed"] });
        void queryClient.invalidateQueries({ queryKey: ["user-posts"] });
      }
    };

    const client = new Client({
      brokerURL: getChatWebSocketUrl(),
      reconnectDelay: 2000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: async () => {
        const bearer = await ensureFreshAccessToken();
        client.connectHeaders = bearer
          ? { Authorization: `Bearer ${bearer}` }
          : {};
      },
      onConnect: () => {
        setStompConnected(true);
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
        void queryClient.invalidateQueries({
          queryKey: ["notifications-unread-count"],
        });
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
        void queryClient.invalidateQueries({ queryKey: ["friends"] });
        void queryClient.invalidateQueries({
          queryKey: ["friend-requests-received"],
        });
        void queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] });

        client.subscribe("/user/queue/notifications", (frame) => {
          try {
            const notif = notificationViewSchema.parse(JSON.parse(frame.body));

            queryClient.setQueryData<NotificationPageResponseDto>(
              ["notifications", 0],
              (prev) => {
                if (!prev) return prev;
                if (prev.items.some((item) => item.id === notif.id)) {
                  return prev;
                }
                const nextUnread = notif.read
                  ? prev.unreadCount
                  : prev.unreadCount + 1;
                return {
                  ...prev,
                  items: [notif, ...prev.items].slice(0, prev.size),
                  unreadCount: nextUnread,
                };
              }
            );

            if (!notif.read) {
              queryClient.setQueryData<number>(
                ["notifications-unread-count"],
                (prev = 0) => prev + 1
              );
            }

            void queryClient.invalidateQueries({ queryKey: ["notifications"] });
            void queryClient.invalidateQueries({
              queryKey: ["notifications-unread-count"],
            });

            switch (notif.type) {
              case "FRIEND_REQUEST":
                invalidateRelationshipQueries(false);
                break;
              case "FRIEND_ACCEPTED":
                invalidateRelationshipQueries(true);
                break;
              case "POST_COMMENT":
              case "POST_LIKE":
                void queryClient.invalidateQueries({ queryKey: ["social-feed"] });
                void queryClient.invalidateQueries({ queryKey: ["user-posts"] });
                void queryClient.invalidateQueries({ queryKey: ["post-comments"] });
                break;
              case "PROFILE_LIKE":
                void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
                if (notif.actorId) {
                  void queryClient.invalidateQueries({
                    queryKey: ["public-profile", notif.actorId],
                  });
                }
                break;
              case "AVATAR_MAKEOVER":
                void queryClient.invalidateQueries({
                  queryKey: ["my-avatar-makeovers"],
                });
                void queryClient.invalidateQueries({
                  queryKey: ["active-avatar-makeovers"],
                });
                break;
              case "MYSTERY_SKETCH_REVEAL":
                void queryClient.invalidateQueries({ queryKey: ["conversations"] });
                void queryClient.invalidateQueries({
                  queryKey: ["chat-unread-count"],
                });
                void queryClient.invalidateQueries({
                  queryKey: ["mystery-sketch-current"],
                });
                break;
              case "DIRECT_MESSAGE":
                void queryClient.invalidateQueries({ queryKey: ["conversations"] });
                void queryClient.invalidateQueries({
                  queryKey: ["chat-unread-count"],
                });
                if (notif.referenceId) {
                  void queryClient.invalidateQueries({
                    queryKey: ["conversation-messages", notif.referenceId],
                  });
                } else {
                  void queryClient.invalidateQueries({
                    queryKey: ["conversation-messages"],
                  });
                }
                break;
            }

            const isViewingTargetChat =
              notif.type === "DIRECT_MESSAGE" &&
              notif.referenceId != null &&
              useUiStore.getState().activeChatConversationId === notif.referenceId &&
              typeof document !== "undefined" &&
              document.visibilityState === "visible";

            if (!isViewingTargetChat) {
              let targetHref = "/notifications";
              let toastTitle = notif.actorDisplayName
                ? `${notif.actorDisplayName}: ${notif.title}`
                : notif.title;
              let toastDescription = notif.body ?? undefined;
              switch (notif.type) {
                case "FRIEND_REQUEST":
                  targetHref = "/friends";
                  break;
                case "FRIEND_ACCEPTED":
                  targetHref = notif.actorId
                    ? userProfileHref(notif.actorId)
                    : "/friends";
                  break;
                case "PROFILE_LIKE":
                  targetHref = notif.actorId
                    ? userProfileHref(notif.actorId)
                    : "/discover";
                  break;
                case "AVATAR_MAKEOVER":
                  targetHref = "/profile?makeovers=1";
                  break;
                case "MYSTERY_SKETCH_REVEAL":
                  targetHref = notif.referenceId
                    ? `/chats?conversationId=${notif.referenceId}`
                    : "/discover";
                  break;
                case "DIRECT_MESSAGE":
                  targetHref = notif.referenceId
                    ? `/chats?conversationId=${notif.referenceId}`
                    : "/chats";
                  toastTitle = notif.actorDisplayName
                    ? `Message from ${notif.actorDisplayName}`
                    : "New message";
                  toastDescription = notif.body ?? undefined;
                  break;
                case "POST_COMMENT":
                case "POST_LIKE":
                  targetHref = "/feed";
                  break;
              }
              pushToast({
                title: toastTitle,
                description: toastDescription,
                variant: "info",
                href: targetHref,
                actorName: notif.actorDisplayName,
                avatarUrl: notif.actorAvatarUrl ?? null,
              });
            }
          } catch {
            // Ignore malformed notification frame
          }
        });

        client.subscribe("/user/queue/relationships", (frame) => {
          try {
            const event = relationshipSyncEventSchema.parse(
              JSON.parse(frame.body)
            );
            if (
              event.requestId &&
              (event.eventType === "REQUEST_ACCEPTED" ||
                event.eventType === "REQUEST_REJECTED" ||
                event.eventType === "REQUEST_CANCELLED")
            ) {
              queryClient.setQueryData<FriendRequestViewDto[]>(
                ["friend-requests-received"],
                (prev) =>
                  prev?.filter((item) => item.requestId !== event.requestId)
              );
              queryClient.setQueryData<FriendRequestViewDto[]>(
                ["friend-requests-sent"],
                (prev) =>
                  prev?.filter((item) => item.requestId !== event.requestId)
              );
            } else if (event.eventType === "FRIEND_REMOVED") {
              queryClient.setQueryData<FriendSummaryDto[]>(
                ["friends"],
                (prev) =>
                  prev?.filter(
                    (friend) =>
                      friend.userId !== event.actorId &&
                      friend.userId !== event.targetUserId
                  )
              );
            }
            invalidateRelationshipQueries(
              event.eventType === "REQUEST_ACCEPTED" ||
                event.eventType === "FRIEND_REMOVED"
            );
          } catch {
            // Ignore malformed relationship sync frame
          }
        });

        client.subscribe("/user/queue/conversations", (frame) => {
          try {
            const event = chatStreamEventSchema.parse(JSON.parse(frame.body));
            const activeConvId = useUiStore.getState().activeChatConversationId;
            const isTabVisible =
              typeof document !== "undefined" &&
              document.visibilityState === "visible";

            if (event.eventType === "MESSAGE" && event.message) {
              const incoming = event.message;
              const isFromPeer =
                !currentUserId || incoming.senderId !== currentUserId;
              const isOpenAndVisible =
                activeConvId === event.conversationId && isTabVisible;

              queryClient.setQueryData<InfiniteData<MessagePageResponseDto>>(
                ["conversation-messages", event.conversationId],
                (prev) => {
                  if (!prev || prev.pages.length === 0) return prev;
                  const alreadyExists = prev.pages.some((p) =>
                    p.items.some((item) => item.id === incoming.id)
                  );
                  if (alreadyExists) return prev;
                  const [first, ...rest] = prev.pages;
                  return {
                    ...prev,
                    pages: [
                      { ...first, items: [incoming, ...first.items] },
                      ...rest,
                    ],
                  };
                }
              );

              queryClient.setQueryData<ConversationSummaryDto[]>(
                ["conversations"],
                (prev) => {
                  if (!prev) return prev;
                  const idx = prev.findIndex((c) => c.id === event.conversationId);
                  if (idx === -1) return prev;
                  const target = prev[idx];
                  const previewText =
                    incoming.messageType === "DOODLE" ||
                    (incoming.body.startsWith("{") && incoming.body.includes('"strokes"'))
                      ? "Sent a doodle"
                      : incoming.messageType === "LOCATION"
                        ? "Live location"
                        : incoming.messageType === "STICKER"
                          ? "Sticker"
                          : incoming.body.slice(0, 120);
                  const updated: ConversationSummaryDto = {
                    ...target,
                    lastMessagePreview: previewText,
                    lastMessageAt: incoming.createdAt,
                    unreadCount:
                      isFromPeer && !isOpenAndVisible
                        ? target.unreadCount + 1
                        : target.unreadCount,
                  };
                  const remaining = prev.filter(
                    (c) => c.id !== event.conversationId
                  );
                  return [updated, ...remaining];
                }
              );

              if (isFromPeer && !isOpenAndVisible) {
                queryClient.setQueryData<number>(
                  ["chat-unread-count"],
                  (prev = 0) => prev + 1
                );
                if (client.connected) {
                  client.publish({
                    destination: `/app/conversations/${event.conversationId}/delivered`,
                    body: "{}",
                  });
                } else {
                  void markConversationDelivered(event.conversationId);
                }
              }

              void queryClient.invalidateQueries({ queryKey: ["conversations"] });
              void queryClient.invalidateQueries({
                queryKey: ["chat-unread-count"],
              });
            } else if (
              event.eventType === "DELIVERED" ||
              event.eventType === "READ"
            ) {
              const targetStatus =
                event.eventType === "READ" ? "READ" : "DELIVERED";
              queryClient.setQueryData<InfiniteData<MessagePageResponseDto>>(
                ["conversation-messages", event.conversationId],
                (prev) => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    pages: prev.pages.map((page) => ({
                      ...page,
                      items: page.items.map((item) => {
                        if (currentUserId && item.senderId !== currentUserId) {
                          return item;
                        }
                        if (
                          item.status === "READ" ||
                          (targetStatus === "DELIVERED" &&
                            item.status === "DELIVERED")
                        ) {
                          return item;
                        }
                        return { ...item, status: targetStatus };
                      }),
                    })),
                  };
                }
              );
              if (event.eventType === "READ") {
                void queryClient.invalidateQueries({
                  queryKey: ["conversations"],
                });
                void queryClient.invalidateQueries({
                  queryKey: ["chat-unread-count"],
                });
              }
            } else if (
              (event.eventType === "POLL_UPDATED" ||
                event.eventType === "MESSAGE_UPDATED" ||
                event.eventType === "MESSAGE_DELETED") &&
              event.message
            ) {
              const updatedMsg = event.message;
              queryClient.setQueryData<InfiniteData<MessagePageResponseDto>>(
                ["conversation-messages", event.conversationId],
                (prev) => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    pages: prev.pages.map((page) => ({
                      ...page,
                      items: page.items.map((item) =>
                        item.id === updatedMsg.id ? updatedMsg : item
                      ),
                    })),
                  };
                }
              );
              if (event.eventType === "MESSAGE_DELETED") {
                void queryClient.invalidateQueries({ queryKey: ["conversations"] });
              }
            } else if (
              event.eventType === "GROUP_UPDATED" ||
              event.eventType === "REQUEST_ACCEPTED" ||
              event.eventType === "REQUEST_REJECTED"
            ) {
              void queryClient.invalidateQueries({
                queryKey: ["conversations"],
              });
              void queryClient.invalidateQueries({
                queryKey: ["chat-unread-count"],
              });
            }
          } catch {
            // Ignore malformed conversation event frame
          }
        });

        client.subscribe("/user/queue/calls", (frame) => {
          try {
            const event = callSignalEventSchema.parse(JSON.parse(frame.body));
            void handleIncomingCallSignal(event);
          } catch {
            // Ignore malformed call signaling frame
          }
        });

        client.subscribe("/user/queue/sketch-match", (frame) => {
          try {
            const session = mysterySketchViewSchema.parse(JSON.parse(frame.body));
            useSketchMatchStore.getState().setSession(session);
            if (session.status === "REVEALED") {
              void queryClient.invalidateQueries({ queryKey: ["conversations"] });
              void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
            }
          } catch {
            // Ignore malformed sketch match frame
          }
        });

        client.subscribe("/topic/profile-updates", (frame) => {
          try {
            const event = JSON.parse(frame.body) as { userId?: string; kind?: string };
            if (!event?.userId) return;
            void queryClient.invalidateQueries({ queryKey: ["public-profile", event.userId] });
            void queryClient.invalidateQueries({ queryKey: ["user-avatar-makeover", event.userId] });
            void queryClient.invalidateQueries({ queryKey: ["user-posts", event.userId] });
            void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
            void queryClient.invalidateQueries({ queryKey: ["nearby-map"] });
            void queryClient.invalidateQueries({ queryKey: ["people-directory"] });
            void queryClient.invalidateQueries({ queryKey: ["friends"] });
            void queryClient.invalidateQueries({ queryKey: ["friend-requests-received"] });
            void queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] });
            void queryClient.invalidateQueries({ queryKey: ["conversations"] });
            void queryClient.invalidateQueries({ queryKey: ["social-feed"] });
            void queryClient.invalidateQueries({ queryKey: ["story-trays"] });
            void queryClient.invalidateQueries({ queryKey: ["active-avatar-makeovers"] });
            if (event.kind === "AVATAR_MAKEOVER") {
              void fetchActiveAvatarMakeoverMap()
                .then((items) => useAvatarMakeoverStore.getState().setMakeovers(items))
                .catch(() => undefined);
            }
            if (currentUserId && event.userId === currentUserId) {
              void queryClient.invalidateQueries({ queryKey: ["my-profile"] });
              void queryClient.invalidateQueries({ queryKey: ["my-avatar-makeovers"] });
            }
          } catch {
            // Ignore malformed profile sync frame
          }
        });

        registerCallStompSender((conversationId, payload) => {
          if (!client.connected) return false;
          client.publish({
            destination: `/app/conversations/${conversationId}/call`,
            body: JSON.stringify(payload),
          });
          return true;
        });

        useSketchMatchStore.getState().registerStompSender((sessionId, strokeJson) => {
          if (!client.connected) return false;
          client.publish({
            destination: `/app/sketch-matches/${sessionId}/stroke`,
            body: JSON.stringify({ strokeJson }),
          });
          return true;
        });
      },
      onDisconnect: () => {
        setStompConnected(false);
        registerCallStompSender(null);
        useSketchMatchStore.getState().registerStompSender(null);
      },
      onWebSocketClose: () => {
        setStompConnected(false);
        registerCallStompSender(null);
        useSketchMatchStore.getState().registerStompSender(null);
      },
      onStompError: () => {
        setStompConnected(false);
        registerCallStompSender(null);
        useSketchMatchStore.getState().registerStompSender(null);
      },
    });

    const syncOnVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void queryClient.invalidateQueries({
        queryKey: ["notifications-unread-count"],
      });
      void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      void queryClient.invalidateQueries({
        queryKey: ["friend-requests-received"],
      });
      void queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] });
      void queryClient.invalidateQueries({ queryKey: ["public-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["nearby-map"] });
      void queryClient.invalidateQueries({ queryKey: ["people-directory"] });
      void queryClient.invalidateQueries({ queryKey: ["social-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["story-trays"] });
      void queryClient.invalidateQueries({ queryKey: ["active-avatar-makeovers"] });
      void queryClient.invalidateQueries({ queryKey: ["user-avatar-makeover"] });
    };

    window.addEventListener("focus", syncOnVisibility);
    document.addEventListener("visibilitychange", syncOnVisibility);
    client.activate();

    return () => {
      window.removeEventListener("focus", syncOnVisibility);
      document.removeEventListener("visibilitychange", syncOnVisibility);
      registerCallStompSender(null);
      useSketchMatchStore.getState().registerStompSender(null);
      setStompConnected(false);
      void client.deactivate();
    };
  }, [currentUserId, enabled, pushToast, queryClient, setStompConnected]);
}
