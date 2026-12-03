"use client";

import { useEffect } from "react";
import { Client } from "@stomp/stompjs";
import { useQueryClient } from "@tanstack/react-query";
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
      reconnectDelay: 6000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        client.subscribe("/user/queue/notifications", (frame) => {
          try {
            const notif = notificationViewSchema.parse(JSON.parse(frame.body));
            void queryClient.invalidateQueries({ queryKey: ["notifications"] });
            void queryClient.invalidateQueries({
              queryKey: ["notifications-unread-count"],
            });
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
