package com.nearmefriends.api.safety;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.UUID;

@Embeddable
public record UserBlockId(
    @Column(name = "blocker_id", nullable = false) UUID blockerId,
    @Column(name = "blocked_id", nullable = false) UUID blockedId
) implements Serializable {
}
