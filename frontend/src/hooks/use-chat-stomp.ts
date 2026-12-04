"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Client, type StompSubscription } from "@stomp/stompjs";
import { ensureFreshAccessToken } from "@/lib/api-client";
import {
  chatErrorEventSchema,
  chatStreamEventSchema,
  getChatWebSocketUrl,
  type ChatErrorEventDto,
  type ChatStreamEventDto,
} from "@/services/chat";

export function useChatStomp({
  enabled,
  activeConversationId,
  onConversationEvent,
  onInboxEvent,
  onErrorEvent,
}: {
  enabled: boolean;
  activeConversationId: string | null;
  onConversationEvent: (event: ChatStreamEventDto) => void;
  onInboxEvent: (event: ChatStreamEventDto) => void;
  onErrorEvent?: (event: ChatErrorEventDto) => void;
}) {
  const clientRef = useRef<Client | null>(null);
  const convSubRef = useRef<StompSubscription | null>(null);
  const onConversationEventRef = useRef(onConversationEvent);
  const onInboxEventRef = useRef(onInboxEvent);
  const onErrorEventRef = useRef(onErrorEvent);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    onConversationEventRef.current = onConversationEvent;
  }, [onConversationEvent]);

  useEffect(() => {
    onInboxEventRef.current = onInboxEvent;
  }, [onInboxEvent]);

  useEffect(() => {
    onErrorEventRef.current = onErrorEvent;
  }, [onErrorEvent]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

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
        setConnected(true);
        client.subscribe("/user/queue/conversations", (frame) => {
          try {
            const parsed = chatStreamEventSchema.parse(JSON.parse(frame.body));
            onInboxEventRef.current(parsed);
          } catch {
            // Ignore malformed event frame
          }
        });
        client.subscribe("/user/queue/errors", (frame) => {
          try {
            const parsed = chatErrorEventSchema.parse(JSON.parse(frame.body));
            onErrorEventRef.current?.(parsed);
          } catch {
            // Ignore malformed error frame
          }
        });
      },
      onDisconnect: () => setConnected(false),
      onWebSocketClose: () => setConnected(false),
      onStompError: (frame) => {
        setConnected(false);
        const message = frame.headers?.message?.trim();
        if (message) {
          onErrorEventRef.current?.({
            conversationId: null,
            code: "STOMP_ERROR",
            message,
            timestamp: new Date().toISOString(),
          });
        }
      },
    });

    client.activate();
    clientRef.current = client;

    return () => {
      convSubRef.current?.unsubscribe();
      convSubRef.current = null;
      void client.deactivate();
      clientRef.current = null;
      setConnected(false);
    };
  }, [enabled]);

  useEffect(() => {
    const client = clientRef.current;
    convSubRef.current?.unsubscribe();
    convSubRef.current = null;

    if (!connected || !client || !activeConversationId) {
      return;
    }

    convSubRef.current = client.subscribe(
      `/topic/conversations/${activeConversationId}`,
      (frame) => {
        try {
          const parsed = chatStreamEventSchema.parse(JSON.parse(frame.body));
          onConversationEventRef.current(parsed);
        } catch {
          // Ignore malformed event frame
        }
      }
    );

    return () => {
      convSubRef.current?.unsubscribe();
      convSubRef.current = null;
    };
  }, [connected, activeConversationId]);

  const sendMessage = useCallback(
    (
      conversationId: string,
      body: string,
      replyToMessageId?: string | null
    ): boolean => {
      const client = clientRef.current;
      if (!client || !client.connected) {
        return false;
      }
      client.publish({
        destination: `/app/conversations/${conversationId}/send`,
        body: JSON.stringify(
          replyToMessageId ? { body, replyToMessageId } : { body }
        ),
      });
      return true;
    },
    []
  );

  const sendTyping = useCallback(
    (conversationId: string, typing: boolean) => {
      const client = clientRef.current;
      if (!client || !client.connected) return false;
      client.publish({
        destination: `/app/conversations/${conversationId}/typing`,
        body: JSON.stringify({ typing }),
      });
      return true;
    },
    []
  );

  const sendRead = useCallback((conversationId: string): boolean => {
    const client = clientRef.current;
    if (!client || !client.connected) return false;
    client.publish({
      destination: `/app/conversations/${conversationId}/read`,
      body: "{}",
    });
    return true;
  }, []);

  const sendDelivered = useCallback((conversationId: string): boolean => {
    const client = clientRef.current;
    if (!client || !client.connected) return false;
    client.publish({
      destination: `/app/conversations/${conversationId}/delivered`,
      body: "{}",
    });
    return true;
  }, []);

  const isConnected = enabled && connected;

  return {
    connected: isConnected,
    sendMessage,
    sendTyping,
    sendRead,
    sendDelivered,
  };
}
