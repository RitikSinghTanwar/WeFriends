package com.nearmefriends.api.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.UUID;

@Embeddable
public record ConversationMemberId(
    @Column(name = "conversation_id", nullable = false) UUID conversationId,
    @Column(name = "user_id", nullable = false) UUID userId
) implements Serializable {
}
