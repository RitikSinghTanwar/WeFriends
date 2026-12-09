package com.nearmefriends.api.chat;

import com.nearmefriends.api.common.ReactionUtils.ReactionBadge;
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

    public record MessageReactionRequest(
        @NotBlank(message = "Reaction emoji is required")
        @Size(max = 16, message = "Reaction emoji too long")
        String emoji
    ) {
    }

    public record ChatPeerSummary(
        UUID userId,
        String displayName,
        String avatarUrl,
        String gender,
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
        ReplyPreview replyTo,
        List<ReactionBadge> reactions
    ) {
        public MessageView(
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
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, replyTo, List.of());
        }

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
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, null, List.of());
        }
    }

    public record ConversationSummary(
        UUID id,
        ChatPeerSummary peer,
        String lastMessagePreview,
        Instant lastMessageAt,
        long unreadCount,
        ConversationRequestStatus requestStatus,
        UUID requestedByUserId
    ) {
        public ConversationSummary(
            UUID id,
            ChatPeerSummary peer,
            String lastMessagePreview,
            Instant lastMessageAt,
            long unreadCount
        ) {
            this(
                id,
                peer,
                lastMessagePreview,
                lastMessageAt,
                unreadCount,
                ConversationRequestStatus.ACCEPTED,
                null
            );
        }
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

    public enum CallMediaType {
        AUDIO,
        VIDEO
    }

    public enum CallSignalType {
        OFFER,
        RINGING,
        ANSWER,
        ICE_CANDIDATE,
        DECLINE,
        BUSY,
        HANGUP
    }

    public record CallSignalRequest(
        @NotBlank(message = "Call ID is required")
        @Size(max = 64, message = "Call ID is too long")
        String callId,
        @NotNull(message = "Signal type is required")
        CallSignalType signalType,
        CallMediaType mediaType,
        @Size(max = 65536, message = "SDP payload is too large")
        String sdp,
        @Size(max = 8192, message = "ICE candidate payload is too large")
        String candidate
    ) {
    }

    public record CallSignalEvent(
        String callId,
        UUID conversationId,
        UUID actorId,
        String actorDisplayName,
        String actorAvatarUrl,
        CallSignalType signalType,
        CallMediaType mediaType,
        String sdp,
        String candidate,
        Instant timestamp
    ) {
    }

    public record ChatErrorEvent(
        UUID conversationId,
        String code,
        String message,
        Instant timestamp
    ) {
    }

    public record IceServerConfig(
        List<String> urls,
        String username,
        String credential
    ) {
    }

    public record IceServersResponse(List<IceServerConfig> iceServers) {
    }
}
