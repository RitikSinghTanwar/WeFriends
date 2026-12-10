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

    public record CreateGroupConversationRequest(
        @NotBlank(message = "Group name is required")
        @Size(min = 2, max = 80, message = "Group name must be between 2 and 80 characters")
        String title,
        @NotNull(message = "Select at least one friend for the group")
        @Size(min = 1, max = 25, message = "A group can include 1 to 25 friends")
        List<UUID> memberIds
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
        List<ReactionBadge> reactions,
        String senderDisplayName,
        String senderAvatarUrl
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
            ReplyPreview replyTo,
            List<ReactionBadge> reactions
        ) {
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, replyTo, reactions, null, null);
        }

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
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, replyTo, List.of(), null, null);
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
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, null, List.of(), null, null);
        }
    }

    public record ConversationSummary(
        UUID id,
        ChatPeerSummary peer,
        String lastMessagePreview,
        Instant lastMessageAt,
        long unreadCount,
        ConversationRequestStatus requestStatus,
        UUID requestedByUserId,
        ConversationType type,
        String title,
        int memberCount,
        List<ChatPeerSummary> members
    ) {
        public ConversationSummary(
            UUID id,
            ChatPeerSummary peer,
            String lastMessagePreview,
            Instant lastMessageAt,
            long unreadCount,
            ConversationRequestStatus requestStatus,
            UUID requestedByUserId
        ) {
            this(
                id,
                peer,
                lastMessagePreview,
                lastMessageAt,
                unreadCount,
                requestStatus,
                requestedByUserId,
                ConversationType.DIRECT,
                null,
                2,
                peer != null ? List.of(peer) : List.of()
            );
        }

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
                null,
                ConversationType.DIRECT,
                null,
                2,
                peer != null ? List.of(peer) : List.of()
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
