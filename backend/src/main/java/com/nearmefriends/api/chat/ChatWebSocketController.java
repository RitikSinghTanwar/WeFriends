package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.ChatErrorEvent;
import com.nearmefriends.api.chat.ChatDtos.SendMessageRequest;
import com.nearmefriends.api.chat.ChatDtos.TypingSignalRequest;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.security.AuthenticatedUser;
import java.security.Principal;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

@Controller
@Profile("!dev-no-db")
public class ChatWebSocketController {

    private final ChatService chatService;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatWebSocketController(ChatService chatService, SimpMessagingTemplate messagingTemplate) {
        this.chatService = chatService;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/conversations/{conversationId}/send")
    public void handleSend(
        @DestinationVariable UUID conversationId,
        @Payload SendMessageRequest payload,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        try {
            if (payload != null && payload.replyToMessageId() != null) {
                chatService.sendMessage(userId, conversationId, payload.body(), payload.replyToMessageId());
            } else {
                chatService.sendMessage(userId, conversationId, payload != null ? payload.body() : null);
            }
        } catch (ForbiddenException | BadRequestException | NotFoundException ex) {
            String errorMessage = ex instanceof ForbiddenException
                    && ex.getMessage() != null
                    && ex.getMessage().contains("unavailable")
                ? "This conversation is no longer available."
                : ex.getMessage();
            messagingTemplate.convertAndSendToUser(
                principal.getName(),
                "/queue/errors",
                new ChatErrorEvent(conversationId, "CHAT_ERROR", errorMessage, Instant.now())
            );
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

    @MessageExceptionHandler({
        ForbiddenException.class,
        BadRequestException.class,
        NotFoundException.class,
        IllegalArgumentException.class,
        AccessDeniedException.class
    })
    @SendToUser("/queue/errors")
    public ChatErrorEvent handleMessagingException(Exception ex) {
        return new ChatErrorEvent(null, "CHAT_ERROR", ex.getMessage(), Instant.now());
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
