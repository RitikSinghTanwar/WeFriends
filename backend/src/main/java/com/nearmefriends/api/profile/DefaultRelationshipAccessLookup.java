package com.nearmefriends.api.profile;

import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class DefaultRelationshipAccessLookup implements RelationshipAccessLookup {

    @Override
    public boolean areFriends(UUID userA, UUID userB) {
        return false;
    }

    @Override
    public boolean isBlockedEitherWay(UUID userA, UUID userB) {
        return false;
    }

    @Override
    public int countMutualFriends(UUID viewerId, UUID targetUserId) {
        return 0;
    }
}

