package com.nearmefriends.api.notification;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class NotificationDtos {

    private NotificationDtos() {
    }

    public record NotificationView(
        UUID id,
        NotificationType type,
        UUID actorId,
        String actorDisplayName,
        String actorAvatarUrl,
        String referenceType,
        UUID referenceId,
        String title,
        String body,
        boolean read,
        Instant readAt,
        Instant createdAt
    ) {
    }

    public record NotificationPageResponse(
        List<NotificationView> items,
        int page,
        int size,
        boolean hasNext,
        long unreadCount
    ) {
    }

    public record NotificationUnreadCountResponse(long unreadCount) {
    }

    public record NotificationPreferencesDto(
        boolean friendRequests,
        boolean messages,
        boolean postActivity,
        boolean pushEnabled
    ) {
        public static NotificationPreferencesDto from(NotificationPreference pref) {
            return new NotificationPreferencesDto(
                pref.isFriendRequests(),
                pref.isMessages(),
                pref.isPostActivity(),
                pref.isPushEnabled()
            );
        }
    }

    public record UpdateNotificationPreferencesRequest(
        boolean friendRequests,
        boolean messages,
        boolean postActivity,
        boolean pushEnabled
    ) {
    }
}
