"use client";

import { useEffect } from "react";
import { Client } from "@stomp/stompjs";
import { useQueryClient } from "@tanstack/react-query";
import { getAccessTokenFallback } from "@/lib/api-client";
import { getChatWebSocketUrl } from "@/services/chat";
import { notificationViewSchema } from "@/services/notifications";
import { useUiStore } from "@/store/ui-store";

export function useNotificationStream(enabled: boolean) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);

  useEffect(() => {
    if (!enabled) return;

    const client = new Client({
      brokerURL: getChatWebSocketUrl(),
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: () => {
        const bearer = getAccessTokenFallback();
        client.connectHeaders = bearer
          ? { Authorization: `Bearer ${bearer}` }
          : {};
      },
      onConnect: () => {
        client.subscribe("/user/queue/notifications", (frame) => {
          try {
            const notif = notificationViewSchema.parse(JSON.parse(frame.body));
            void queryClient.invalidateQueries({ queryKey: ["notifications"] });
            void queryClient.invalidateQueries({
              queryKey: ["notifications-unread-count"],
            });
            if (notif.type === "DIRECT_MESSAGE") {
              void queryClient.invalidateQueries({ queryKey: ["conversations"] });
              void queryClient.invalidateQueries({ queryKey: ["chat-unread-count"] });
              void queryClient.invalidateQueries({ queryKey: ["conversation-messages"] });
            }
            pushToast({
              title: `${notif.actorDisplayName}: ${notif.title}`,
              description: notif.body ?? undefined,
              variant: "info",
            });
          } catch {
            // Ignore malformed notification frame
          }
        });
      },
    });

    client.activate();

    return () => {
      client.deactivate();
    };
  }, [enabled, pushToast, queryClient]);
}
