package com.nearmefriends.api.security;

import java.util.UUID;

public interface ConversationMembershipChecker {
    boolean isMember(UUID userId, UUID conversationId);
}
