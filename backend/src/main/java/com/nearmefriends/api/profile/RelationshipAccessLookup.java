package com.nearmefriends.api.profile;

import java.util.Set;
import java.util.UUID;

/**
 * Decouples profile, discovery, and feed visibility evaluation from friendship and safety modules.
 */
public interface RelationshipAccessLookup {
    boolean areFriends(UUID userA, UUID userB);

    boolean isBlockedEitherWay(UUID userA, UUID userB);

    int countMutualFriends(UUID viewerId, UUID targetUserId);

    default Set<UUID> listFriendIds(UUID userId) {
        return Set.of();
    }
}

