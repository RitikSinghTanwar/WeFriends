package com.nearmefriends.api.sketchmatch;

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
@Table(name = "mystery_sketch_sessions")
public class MysterySketchSession {

    @Id
    private UUID id;

    @Column(name = "player_a_id", nullable = false)
    private UUID playerAId;

    @Column(name = "player_b_id")
    private UUID playerBId;

    @Column(nullable = false, length = 180)
    private String prompt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private MysterySketchStatus status = MysterySketchStatus.WAITING;

    @Column(name = "strokes_json", nullable = false, columnDefinition = "TEXT")
    private String strokesJson = "{\"width\":360,\"height\":240,\"strokes\":[]}";

    @Column(name = "player_a_reveal")
    private Boolean playerAReveal;

    @Column(name = "player_b_reveal")
    private Boolean playerBReveal;

    @Column(name = "conversation_id")
    private UUID conversationId;

    @Column(name = "radius_km", nullable = false)
    private int radiusKm = 25;

    @Column(name = "drawing_ends_at")
    private Instant drawingEndsAt;

    @Column(name = "expires_at", nullable = false)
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

    public UUID getPlayerAId() {
        return playerAId;
    }

    public void setPlayerAId(UUID playerAId) {
        this.playerAId = playerAId;
    }

    public UUID getPlayerBId() {
        return playerBId;
    }

    public void setPlayerBId(UUID playerBId) {
        this.playerBId = playerBId;
    }

    public String getPrompt() {
        return prompt;
    }

    public void setPrompt(String prompt) {
        this.prompt = prompt;
    }

    public MysterySketchStatus getStatus() {
        return status;
    }

    public void setStatus(MysterySketchStatus status) {
        this.status = status;
    }

    public String getStrokesJson() {
        return strokesJson;
    }

    public void setStrokesJson(String strokesJson) {
        this.strokesJson = strokesJson;
    }

    public Boolean getPlayerAReveal() {
        return playerAReveal;
    }

    public void setPlayerAReveal(Boolean playerAReveal) {
        this.playerAReveal = playerAReveal;
    }

    public Boolean getPlayerBReveal() {
        return playerBReveal;
    }

    public void setPlayerBReveal(Boolean playerBReveal) {
        this.playerBReveal = playerBReveal;
    }

    public UUID getConversationId() {
        return conversationId;
    }

    public void setConversationId(UUID conversationId) {
        this.conversationId = conversationId;
    }

    public int getRadiusKm() {
        return radiusKm;
    }

    public void setRadiusKm(int radiusKm) {
        this.radiusKm = radiusKm;
    }

    public Instant getDrawingEndsAt() {
        return drawingEndsAt;
    }

    public void setDrawingEndsAt(Instant drawingEndsAt) {
        this.drawingEndsAt = drawingEndsAt;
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
