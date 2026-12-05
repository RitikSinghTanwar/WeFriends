package com.nearmefriends.api.friendship;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public final class FriendshipDtos {

    private FriendshipDtos() {
    }

    public record SendFriendRequest(
        @NotNull(message = "Target user ID is required")
        UUID targetUserId
    ) {
    }

    public record FriendRequestView(
        UUID requestId,
        UUID userId,
        String displayName,
        String avatarUrl,
        String gender,
        String city,
        FriendRequestStatus status,
        Instant createdAt
    ) {
    }

    public enum RelationshipState {
        SELF,
        FRIENDS,
        REQUEST_SENT,
        REQUEST_RECEIVED,
        NONE
    }

    public record RelationshipStatusResponse(
        UUID targetUserId,
        RelationshipState status,
        UUID pendingRequestId
    ) {
    }

    public record FriendSummary(
        UUID userId,
        String displayName,
        String avatarUrl,
        String gender,
        String city,
        String areaLabel,
        Instant friendsSince
    ) {
    }

    public enum RelationshipEventType {
        REQUEST_SENT,
        REQUEST_ACCEPTED,
        REQUEST_REJECTED,
        REQUEST_CANCELLED,
        FRIEND_REMOVED
    }

    public record RelationshipSyncEvent(
        RelationshipEventType eventType,
        UUID requestId,
        UUID actorId,
        UUID targetUserId,
        Instant occurredAt
    ) {
    }
}

