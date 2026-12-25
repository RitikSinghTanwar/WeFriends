package com.nearmefriends.api.common;

import java.util.UUID;

public final class SocialEvents {

    private SocialEvents() {
    }

    public record FriendRequestSentEvent(UUID requestId, UUID senderId, UUID receiverId) {
    }

    public record FriendRequestAcceptedEvent(UUID requestId, UUID accepterId, UUID requesterId) {
    }

    public record PostCommentedEvent(UUID postId, UUID postAuthorId, UUID commenterId) {
    }

    public record PostLikedEvent(UUID postId, UUID postAuthorId, UUID likerId) {
    }

    public record ProfileLikedByUserEvent(UUID actorId, UUID targetUserId) {
    }

    public record DirectMessageSentEvent(UUID conversationId, UUID messageId, UUID senderId, UUID recipientId) {
    }

    public record UserBlockedEvent(UUID blockerId, UUID blockedId) {
    }

    public record UserStatusModeratedEvent(UUID userId, String newStatus) {
    }

    public record ContentRemovedEvent(String targetType, UUID targetId) {
    }

    public record ProfileUpdatedEvent(UUID userId, String kind) {
    }
}

