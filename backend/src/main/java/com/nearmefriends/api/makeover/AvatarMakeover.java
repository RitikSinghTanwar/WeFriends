package com.nearmefriends.api.makeover;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "avatar_makeovers")
public class AvatarMakeover {

    @Id
    private UUID id;

    @Column(name = "target_user_id", nullable = false)
    private UUID targetUserId;

    @Column(name = "artist_user_id", nullable = false)
    private UUID artistUserId;

    @Column(name = "strokes_json", nullable = false, columnDefinition = "TEXT")
    private String strokesJson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private AvatarMakeoverStatus status = AvatarMakeoverStatus.PENDING;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getTargetUserId() {
        return targetUserId;
    }

    public void setTargetUserId(UUID targetUserId) {
        this.targetUserId = targetUserId;
    }

    public UUID getArtistUserId() {
        return artistUserId;
    }

    public void setArtistUserId(UUID artistUserId) {
        this.artistUserId = artistUserId;
    }

    public String getStrokesJson() {
        return strokesJson;
    }

    public void setStrokesJson(String strokesJson) {
        this.strokesJson = strokesJson;
    }

    public AvatarMakeoverStatus getStatus() {
        return status;
    }

    public void setStatus(AvatarMakeoverStatus status) {
        this.status = status;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(Instant expiresAt) {
        this.expiresAt = expiresAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
