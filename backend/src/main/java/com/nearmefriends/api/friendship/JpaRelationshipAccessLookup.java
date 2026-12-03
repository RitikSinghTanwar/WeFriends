package com.nearmefriends.api.friendship;

import com.nearmefriends.api.profile.BlockLookup;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Primary
@Profile("!dev-no-db")
public class JpaRelationshipAccessLookup implements RelationshipAccessLookup {

    private final FriendshipRepository friendshipRepository;
    private final BlockLookup blockLookup;

    public JpaRelationshipAccessLookup(FriendshipRepository friendshipRepository, BlockLookup blockLookup) {
        this.friendshipRepository = friendshipRepository;
        this.blockLookup = blockLookup;
    }

    @Override
    public boolean areFriends(UUID userA, UUID userB) {
        if (userA == null || userB == null || userA.equals(userB)) {
            return false;
        }
        return friendshipRepository.existsByUserLowIdAndUserHighId(
            Friendship.low(userA, userB),
            Friendship.high(userA, userB)
        );
    }

    @Override
    public boolean isBlockedEitherWay(UUID userA, UUID userB) {
        if (userA == null || userB == null || userA.equals(userB)) {
            return false;
        }
        return blockLookup.isBlockedEitherWay(userA, userB);
    }

    @Override
    public int countMutualFriends(UUID viewerId, UUID targetUserId) {
        if (viewerId == null || targetUserId == null || viewerId.equals(targetUserId)) {
            return 0;
        }
        Set<UUID> viewerFriends = friendIds(viewerId);
        Set<UUID> targetFriends = friendIds(targetUserId);
        viewerFriends.retainAll(targetFriends);
        return viewerFriends.size();
    }

    @Override
    public Set<UUID> listFriendIds(UUID userId) {
        if (userId == null) {
            return Set.of();
        }
        return friendIds(userId);
    }

    private Set<UUID> friendIds(UUID userId) {
        return friendshipRepository.findAllForUser(userId).stream()
            .map(f -> f.getUserLowId().equals(userId) ? f.getUserHighId() : f.getUserLowId())
            .collect(Collectors.toSet());
    }
}

