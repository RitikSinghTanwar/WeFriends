package com.nearmefriends.api.security;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.context.event.EventListener;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Service
public class WebSocketPresenceService {

    private final Map<UUID, AtomicInteger> activeConnections = new ConcurrentHashMap<>();

    @EventListener
    public void onSessionConnected(SessionConnectedEvent event) {
        UUID userId = extractUserId(event.getUser());
        if (userId != null) {
            activeConnections.computeIfAbsent(userId, ignored -> new AtomicInteger(0)).incrementAndGet();
        }
    }

    @EventListener
    public void onSessionDisconnected(SessionDisconnectEvent event) {
        UUID userId = extractUserId(event.getUser());
        if (userId != null) {
            activeConnections.computeIfPresent(userId, (ignored, count) -> {
                int remaining = count.decrementAndGet();
                return remaining <= 0 ? null : count;
            });
        }
    }

    public boolean isOnline(UUID userId) {
        if (userId == null) {
            return false;
        }
        AtomicInteger count = activeConnections.get(userId);
        return count != null && count.get() > 0;
    }

    private UUID extractUserId(Principal principal) {
        if (principal instanceof AuthenticatedUser authUser) {
            return authUser.userId();
        }
        if (principal instanceof Authentication auth && auth.getPrincipal() instanceof AuthenticatedUser authUser) {
            return authUser.userId();
        }
        if (principal != null) {
            try {
                return UUID.fromString(principal.getName());
            } catch (IllegalArgumentException ignored) {
                return null;
            }
        }
        return null;
    }
}
