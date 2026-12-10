package com.nearmefriends.api.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.UUID;

@Embeddable
public record ChatPollVoteId(
    @Column(name = "poll_id", nullable = false)
    UUID pollId,
    @Column(name = "option_id", nullable = false)
    UUID optionId,
    @Column(name = "user_id", nullable = false)
    UUID userId
) implements Serializable {
}
