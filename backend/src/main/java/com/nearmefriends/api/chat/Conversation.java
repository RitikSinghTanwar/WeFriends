package com.nearmefriends.api.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "conversations")
public class Conversation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ConversationType type = ConversationType.DIRECT;

    @Column(name = "direct_pair_key", nullable = false, unique = true, length = 100)
    private String directPairKey;

    @Column(length = 100)
    private String title;

    @Column(name = "created_by_user_id")
    private UUID createdByUserId;

    @Column(name = "avatar_key", length = 255)
    private String avatarKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "manage_mode", nullable = false, length = 24)
    private GroupManageMode manageMode = GroupManageMode.ADMIN_ONLY;

    @Column(name = "last_message_at")
    private Instant lastMessageAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "request_status", nullable = false, length = 24)
    private ConversationRequestStatus requestStatus = ConversationRequestStatus.ACCEPTED;

    @Column(name = "requested_by_user_id")
    private UUID requestedByUserId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public static String directPairKey(UUID userA, UUID userB) {
        return userA.compareTo(userB) < 0 ? userA + ":" + userB : userB + ":" + userA;
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public ConversationType getType() {
        return type;
    }

    public void setType(ConversationType type) {
        this.type = type;
    }

    public String getDirectPairKey() {
        return directPairKey;
    }

    public void setDirectPairKey(String directPairKey) {
        this.directPairKey = directPairKey;
    }

    public Instant getLastMessageAt() {
        return lastMessageAt;
    }

    public void setLastMessageAt(Instant lastMessageAt) {
        this.lastMessageAt = lastMessageAt;
    }

    public ConversationRequestStatus getRequestStatus() {
        return requestStatus;
    }

    public void setRequestStatus(ConversationRequestStatus requestStatus) {
        this.requestStatus = requestStatus;
    }

    public UUID getRequestedByUserId() {
        return requestedByUserId;
    }

    public void setRequestedByUserId(UUID requestedByUserId) {
        this.requestedByUserId = requestedByUserId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public UUID getCreatedByUserId() {
        return createdByUserId;
    }

    public void setCreatedByUserId(UUID createdByUserId) {
        this.createdByUserId = createdByUserId;
    }

    public String getAvatarKey() {
        return avatarKey;
    }

    public void setAvatarKey(String avatarKey) {
        this.avatarKey = avatarKey;
    }

    public GroupManageMode getManageMode() {
        return manageMode != null ? manageMode : GroupManageMode.ADMIN_ONLY;
    }

    public void setManageMode(GroupManageMode manageMode) {
        this.manageMode = manageMode != null ? manageMode : GroupManageMode.ADMIN_ONLY;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
