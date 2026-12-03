package com.nearmefriends.api.profile;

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
@Table(name = "privacy_settings")
public class PrivacySettings {

    @Id
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "profile_visibility", nullable = false, length = 32)
    private ProfileVisibility profileVisibility = ProfileVisibility.PUBLIC_NEARBY;

    @Column(nullable = false)
    private boolean discoverable = true;

    @Enumerated(EnumType.STRING)
    @Column(name = "friend_request_policy", nullable = false, length = 32)
    private FriendRequestPolicy friendRequestPolicy = FriendRequestPolicy.EVERYONE;

    @Enumerated(EnumType.STRING)
    @Column(name = "message_policy", nullable = false, length = 32)
    private MessagePolicy messagePolicy = MessagePolicy.FRIENDS_ONLY;

    @Column(name = "show_online_status", nullable = false)
    private boolean showOnlineStatus = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() {
        this.updatedAt = Instant.now();
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public ProfileVisibility getProfileVisibility() {
        return profileVisibility;
    }

    public void setProfileVisibility(ProfileVisibility profileVisibility) {
        this.profileVisibility = profileVisibility;
    }

    public boolean isDiscoverable() {
        return discoverable;
    }

    public void setDiscoverable(boolean discoverable) {
        this.discoverable = discoverable;
    }

    public FriendRequestPolicy getFriendRequestPolicy() {
        return friendRequestPolicy;
    }

    public void setFriendRequestPolicy(FriendRequestPolicy friendRequestPolicy) {
        this.friendRequestPolicy = friendRequestPolicy;
    }

    public MessagePolicy getMessagePolicy() {
        return messagePolicy;
    }

    public void setMessagePolicy(MessagePolicy messagePolicy) {
        this.messagePolicy = messagePolicy;
    }

    public boolean isShowOnlineStatus() {
        return showOnlineStatus;
    }

    public void setShowOnlineStatus(boolean showOnlineStatus) {
        this.showOnlineStatus = showOnlineStatus;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}

