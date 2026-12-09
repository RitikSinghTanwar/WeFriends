package com.nearmefriends.api.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.UUID;

@Embeddable
public record ChatMessageReactionId(
    @Column(name = "message_id", nullable = false) UUID messageId,
    @Column(name = "user_id", nullable = false) UUID userId
) implements Serializable {
}
