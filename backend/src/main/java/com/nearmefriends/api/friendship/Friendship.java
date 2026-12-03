package com.nearmefriends.api.friendship;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "friendships")
public class Friendship {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_low_id", nullable = false)
    private UUID userLowId;

    @Column(name = "user_high_id", nullable = false)
    private UUID userHighId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public static UUID low(UUID a, UUID b) {
        return compareUnsigned(a, b) <= 0 ? a : b;
    }

    public static UUID high(UUID a, UUID b) {
        return compareUnsigned(a, b) <= 0 ? b : a;
    }

    /**
     * Compares two UUIDs as unsigned 128-bit big-endian values so Java ordering
     * matches PostgreSQL {@code uuid < uuid} enforced by {@code chk_friendships_canonical_order}.
     */
    public static int compareUnsigned(UUID a, UUID b) {
        int msb = Long.compareUnsigned(a.getMostSignificantBits(), b.getMostSignificantBits());
        return msb != 0 ? msb : Long.compareUnsigned(a.getLeastSignificantBits(), b.getLeastSignificantBits());
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserLowId() {
        return userLowId;
    }

    public void setUserLowId(UUID userLowId) {
        this.userLowId = userLowId;
    }

    public UUID getUserHighId() {
        return userHighId;
    }

    public void setUserHighId(UUID userHighId) {
        this.userHighId = userHighId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}

