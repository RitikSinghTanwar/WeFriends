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
        return a.compareTo(b) < 0 ? a : b;
    }

    public static UUID high(UUID a, UUID b) {
        return a.compareTo(b) < 0 ? b : a;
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

