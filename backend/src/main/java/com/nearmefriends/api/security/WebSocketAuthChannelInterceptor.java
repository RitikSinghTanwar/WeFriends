package com.nearmefriends.api.security;

import java.security.Principal;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.context.annotation.Profile;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component
@Profile("!dev-no-db")
public class WebSocketAuthChannelInterceptor implements ChannelInterceptor {

    private static final Pattern TOPIC_CONVERSATION_PATTERN =
        Pattern.compile("^/topic/conversations/([0-9a-fA-F-]{36})$");
    private static final Pattern APP_CONVERSATION_PATTERN =
        Pattern.compile("^/app/conversations/([0-9a-fA-F-]{36})/(send|typing|read|delivered|call)$");
    private static final Pattern APP_SKETCH_MATCH_PATTERN =
        Pattern.compile("^/app/sketch-matches/([0-9a-fA-F-]{36})/stroke$");

    private final JwtService jwtService;
    private final ConversationMembershipChecker membershipChecker;

    public WebSocketAuthChannelInterceptor(
        JwtService jwtService,
        ConversationMembershipChecker membershipChecker
    ) {
        this.jwtService = jwtService;
        this.membershipChecker = membershipChecker;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();
        if (command == StompCommand.CONNECT) {
            AuthenticatedUser user = resolveUser(accessor.getUser());
            if (user == null) {
                String authHeader = accessor.getFirstNativeHeader("Authorization");
                if (authHeader != null && authHeader.startsWith("Bearer ")) {
                    user = jwtService.parseAccessToken(authHeader.substring(7).trim());
                }
            }
            if (user == null) {
                throw new AccessDeniedException("Authentication required for WebSocket connection");
            }
            accessor.setUser(user);
            return message;
        }

        if (command == StompCommand.SUBSCRIBE) {
            AuthenticatedUser user = requireAuthenticatedUser(accessor);
            String destination = accessor.getDestination();
            if (destination == null) {
                throw new AccessDeniedException("Subscription destination is required");
            }
            if (destination.equals("/user/queue/conversations")
                || destination.equals("/user/queue/errors")
                || destination.equals("/user/queue/notifications")
                || destination.equals("/user/queue/relationships")
                || destination.equals("/user/queue/calls")
                || destination.equals("/user/queue/sketch-match")
                || destination.equals("/topic/profile-updates")) {
                return message;
            }
            UUID conversationId = extractConversationId(TOPIC_CONVERSATION_PATTERN, destination);
            if (conversationId == null || !membershipChecker.isMember(user.userId(), conversationId)) {
                throw new AccessDeniedException("Not authorized to subscribe to this conversation");
            }
            return message;
        }

        if (command == StompCommand.SEND) {
            AuthenticatedUser user = requireAuthenticatedUser(accessor);
            String destination = accessor.getDestination();
            if (destination == null) {
                throw new AccessDeniedException("Message destination is required");
            }
            if (APP_SKETCH_MATCH_PATTERN.matcher(destination).matches()) {
                return message;
            }
            UUID conversationId = extractConversationId(APP_CONVERSATION_PATTERN, destination);
            if (conversationId == null || !membershipChecker.isMember(user.userId(), conversationId)) {
                throw new AccessDeniedException("Not authorized to send to this conversation");
            }
            return message;
        }

        return message;
    }

    private AuthenticatedUser requireAuthenticatedUser(StompHeaderAccessor accessor) {
        AuthenticatedUser user = resolveUser(accessor.getUser());
        if (user == null) {
            throw new AccessDeniedException("WebSocket session is not authenticated");
        }
        return user;
    }

    private AuthenticatedUser resolveUser(Principal principal) {
        if (principal instanceof AuthenticatedUser authUser) {
            return authUser;
        }
        if (principal instanceof Authentication auth && auth.getPrincipal() instanceof AuthenticatedUser authUser) {
            return authUser;
        }
        return null;
    }

    private UUID extractConversationId(Pattern pattern, String destination) {
        Matcher matcher = pattern.matcher(destination);
        if (!matcher.matches()) {
            return null;
        }
        try {
            return UUID.fromString(matcher.group(1));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
