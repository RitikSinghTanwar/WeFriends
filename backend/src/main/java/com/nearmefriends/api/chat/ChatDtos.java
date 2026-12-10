package com.nearmefriends.api.chat;

import com.nearmefriends.api.common.ReactionUtils.ReactionBadge;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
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
        List<UUID> memberIds,
        GroupManageMode manageMode,
        @Pattern(
            regexp = "^[a-zA-Z0-9_-]{2,48}$",
            message = "Avatar preset may contain 2-48 letters, digits, hyphens, or underscores"
        )
        String avatarPresetId
    ) {
        public CreateGroupConversationRequest(String title, List<UUID> memberIds) {
            this(title, memberIds, GroupManageMode.ADMIN_ONLY, null);
        }
    }

    public record UpdateGroupSettingsRequest(
        @Size(min = 2, max = 80, message = "Group name must be between 2 and 80 characters")
        String title,
        GroupManageMode manageMode
    ) {
    }

    public record GroupAvatarPresetRequest(
        @NotBlank(message = "Avatar preset is required")
        @Pattern(
            regexp = "^[a-zA-Z0-9_-]{2,48}$",
            message = "Avatar preset may contain 2-48 letters, digits, hyphens, or underscores"
        )
        String presetId
    ) {
    }

    public record AddGroupMembersRequest(
        @NotNull(message = "Select at least one friend to add")
        @Size(min = 1, max = 25, message = "You can add 1 to 25 friends at a time")
        List<UUID> memberIds
    ) {
    }

    public record UpdateGroupMemberRoleRequest(
        @NotNull(message = "Role is required")
        GroupMemberRole role
    ) {
    }

    public record CreatePollRequest(
        @NotBlank(message = "Poll question is required")
        @Size(max = 240, message = "Poll question cannot exceed 240 characters")
        String question,
        @NotNull(message = "Poll options are required")
        @Size(min = 2, max = 8, message = "Poll must have between 2 and 8 options")
        List<String> options,
        boolean allowMultiple
    ) {
    }

    public record VotePollRequest(
        @NotNull(message = "Option ID is required")
        UUID optionId
    ) {
    }

    public record PollOptionView(
        UUID id,
        String optionText,
        long voteCount,
        boolean votedByViewer,
        List<UUID> voterIds
    ) {
    }

    public record PollView(
        UUID id,
        String question,
        boolean allowMultiple,
        boolean closed,
        long totalVotes,
        UUID createdByUserId,
        List<PollOptionView> options
    ) {
    }

    public record GroupMemberSummary(
        UUID userId,
        String displayName,
        String avatarUrl,
        String gender,
        boolean online,
        GroupMemberRole role,
        boolean creator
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

    public record SendStickerRequest(
        @NotBlank(message = "Sticker provider is required")
        @Pattern(regexp = "^(LOTTIE|OPEN_PEEPS|KLIPY)$", message = "Unsupported sticker provider")
        String provider,
        @NotBlank(message = "Sticker ID is required")
        @Size(max = 160, message = "Sticker ID too long")
        String stickerId,
        @Size(max = 500, message = "Sticker URL too long")
        String stickerUrl,
        boolean animated
    ) {
    }

    public record StickerPayload(
        String provider,
        String stickerId,
        String stickerUrl,
        boolean animated
    ) {
    }

    public record AttachmentView(
        String mediaUrl,
        String fileName,
        String mimeType,
        Long sizeBytes,
        boolean viewOnce,
        Instant viewedAt,
        UUID viewedByUserId
    ) {
    }

    public record ShareLocationRequest(
        @NotNull(message = "Latitude is required")
        @Min(-90) @Max(90)
        Double latitude,
        @NotNull(message = "Longitude is required")
        @Min(-180) @Max(180)
        Double longitude,
        @Size(max = 160, message = "Location label too long")
        String label,
        @NotNull(message = "Duration is required")
        @Min(5) @Max(1440)
        Integer durationMinutes
    ) {
    }

    public record UpdateLocationRequest(
        Double latitude,
        Double longitude,
        boolean stopSharing
    ) {
    }

    public record SendDoodleRequest(
        @NotBlank(message = "Doodle drawing cannot be empty")
        @Size(max = 65536, message = "Doodle drawing payload is too large")
        String doodlePayload
    ) {
    }

    public record SafeSpotSuggestion(
        String name,
        String category,
        double latitude,
        double longitude,
        String addressLabel,
        String distanceLabel
    ) {
    }

    public record SafeSpotsResponse(
        double midpointLatitude,
        double midpointLongitude,
        List<SafeSpotSuggestion> suggestions
    ) {
    }

    public record LocationShareView(
        double latitude,
        double longitude,
        String label,
        Instant expiresAt,
        Instant updatedAt,
        boolean expired
    ) {
    }

    public record ViewOncePhotoResponse(
        MessageView message,
        String dataUrl,
        String mimeType
    ) {
    }

    public record KlipyStickerItem(
        String id,
        String title,
        String url,
        String previewUrl,
        boolean animated
    ) {
    }

    public record KlipyStickerSearchResponse(
        boolean configured,
        List<KlipyStickerItem> items,
        boolean hasNext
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
        String senderAvatarUrl,
        MessageType messageType,
        PollView poll,
        StickerPayload sticker,
        AttachmentView attachment,
        LocationShareView location,
        boolean deleted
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
            List<ReactionBadge> reactions,
            String senderDisplayName,
            String senderAvatarUrl,
            MessageType messageType,
            PollView poll
        ) {
            this(
                id,
                conversationId,
                senderId,
                body,
                status,
                deliveredAt,
                readAt,
                createdAt,
                replyTo,
                reactions,
                senderDisplayName,
                senderAvatarUrl,
                messageType,
                poll,
                null,
                null,
                null,
                false
            );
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
            ReplyPreview replyTo,
            List<ReactionBadge> reactions,
            String senderDisplayName,
            String senderAvatarUrl
        ) {
            this(
                id,
                conversationId,
                senderId,
                body,
                status,
                deliveredAt,
                readAt,
                createdAt,
                replyTo,
                reactions,
                senderDisplayName,
                senderAvatarUrl,
                MessageType.TEXT,
                null,
                null,
                null,
                null,
                false
            );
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
            ReplyPreview replyTo,
            List<ReactionBadge> reactions
        ) {
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, replyTo, reactions, null, null, MessageType.TEXT, null, null, null, null, false);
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
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, replyTo, List.of(), null, null, MessageType.TEXT, null, null, null, null, false);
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
            this(id, conversationId, senderId, body, status, deliveredAt, readAt, createdAt, null, List.of(), null, null, MessageType.TEXT, null, null, null, null, false);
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
        List<ChatPeerSummary> members,
        String avatarUrl,
        GroupManageMode manageMode,
        GroupMemberRole viewerRole,
        List<GroupMemberSummary> groupMembers
    ) {
        public ConversationSummary(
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
            this(
                id,
                peer,
                lastMessagePreview,
                lastMessageAt,
                unreadCount,
                requestStatus,
                requestedByUserId,
                type,
                title,
                memberCount,
                members,
                null,
                type == ConversationType.GROUP ? GroupManageMode.ADMIN_ONLY : null,
                null,
                List.of()
            );
        }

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
                peer != null ? List.of(peer) : List.of(),
                null,
                null,
                null,
                List.of()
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
                peer != null ? List.of(peer) : List.of(),
                null,
                null,
                null,
                List.of()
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
        HANGUP,
        CAMERA_OFF,
        CAMERA_ON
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
