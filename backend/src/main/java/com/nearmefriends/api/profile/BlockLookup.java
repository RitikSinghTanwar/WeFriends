package com.nearmefriends.api.profile;

import java.util.UUID;

public interface BlockLookup {
    boolean isBlockedEitherWay(UUID userA, UUID userB);
}
