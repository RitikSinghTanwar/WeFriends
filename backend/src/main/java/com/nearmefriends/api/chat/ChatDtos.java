package com.nearmefriends.api.chat;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ChatDtos {

    private ChatDtos() {
    }

    public record StartConversationRequest(
        @NotNull(message = "Target user ID is required")
        UUID targetUserId
    ) {
    }

    public record SendMessageRequest(
        @NotBlank(message = "Message body cannot be empty")
        @Size(max = 2000, message = "Message cannot exceed 2000 characters")
        String body,
        UUID replyToMessageId
    ) {
        public SendMessageRequest(String body) {
            this(body, null);
        }
    }

    public record ReplyPreview(
        UUID messageId,
        UUID senderId,
        String body
    ) {
    }

    public record TypingSignalRequest(boolean typing) {
    }

    public record ChatPeerSummary(
        UUID userId,
        String displayName,
        String avatarUrl,
        boolean online
    ) {
    }

    public record MessageView(
        UUID id,
        UUID conversationId,
        UUID senderId,
        String body,
        MessageStatus status,
        Instant deliveredAt,
        Instant readAt,
        Instant createdAt,
        ReplyPreview replyTo
    ) {
        public MessageView(
            UUID id,
            UUID conversationId,
            UUID senderId,
            String body,
            MessageStatus status,
            Instant deliveredAt,
            Instant readAt,
            Instant createdAt
        ) {
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, null);
        }
    }

    public record ConversationSummary(
        UUID id,
        ChatPeerSummary peer,
        String lastMessagePreview,
        Instant lastMessageAt,
        long unreadCount
    ) {
    }

    public record MessagePageResponse(
        List<MessageView> items,
        int page,
        int size,
        boolean hasNext
    ) {
    }

    public record UnreadCountResponse(long unreadCount) {
    }

    public record ChatStreamEvent(
        String eventType,
        UUID conversationId,
        UUID actorId,
        MessageView message,
        Boolean typing,
        Instant timestamp
    ) {
    }
}
