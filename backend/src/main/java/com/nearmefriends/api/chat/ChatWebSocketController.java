package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.SendMessageRequest;
import com.nearmefriends.api.chat.ChatDtos.TypingSignalRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import java.security.Principal;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

@Controller
@Profile("!dev-no-db")
public class ChatWebSocketController {

    private final ChatService chatService;

    public ChatWebSocketController(ChatService chatService) {
        this.chatService = chatService;
    }

    @MessageMapping("/conversations/{conversationId}/send")
    public void handleSend(
        @DestinationVariable UUID conversationId,
        @Payload SendMessageRequest payload,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        if (payload != null && payload.replyToMessageId() != null) {
            chatService.sendMessage(userId, conversationId, payload.body(), payload.replyToMessageId());
        } else {
            chatService.sendMessage(userId, conversationId, payload != null ? payload.body() : null);
        }
    }

    @MessageMapping("/conversations/{conversationId}/typing")
    public void handleTyping(
        @DestinationVariable UUID conversationId,
        @Payload TypingSignalRequest payload,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        chatService.sendTyping(userId, conversationId, payload != null && payload.typing());
    }

    @MessageMapping("/conversations/{conversationId}/read")
    public void handleRead(
        @DestinationVariable UUID conversationId,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        chatService.markRead(userId, conversationId);
    }

    @MessageMapping("/conversations/{conversationId}/delivered")
    public void handleDelivered(
        @DestinationVariable UUID conversationId,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        chatService.markDelivered(userId, conversationId);
    }

    @MessageMapping("/conversations/{conversationId}/call")
    public void handleCallSignal(
        @DestinationVariable UUID conversationId,
        @Payload CallSignalRequest payload,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        chatService.sendCallSignal(userId, conversationId, payload);
    }

    private UUID requireUserId(Principal principal) {
        if (principal instanceof AuthenticatedUser authUser) {
            return authUser.userId();
        }
        if (principal instanceof Authentication auth && auth.getPrincipal() instanceof AuthenticatedUser authUser) {
            return authUser.userId();
        }
        throw new AccessDeniedException("Authentication required");
    }
}
