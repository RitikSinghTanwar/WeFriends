package com.nearmefriends.api.notification;

import com.nearmefriends.api.notification.NotificationDtos.NotificationPageResponse;
import com.nearmefriends.api.notification.NotificationDtos.NotificationPreferencesDto;
import com.nearmefriends.api.notification.NotificationDtos.NotificationUnreadCountResponse;
import com.nearmefriends.api.notification.NotificationDtos.NotificationView;
import com.nearmefriends.api.notification.NotificationDtos.UpdateNotificationPreferencesRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public NotificationPageResponse listNotifications(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return notificationService.listNotifications(principal.userId(), page, size);
    }

    @GetMapping("/unread-count")
    public NotificationUnreadCountResponse getUnreadCount(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return notificationService.getUnreadCount(principal.userId());
    }

    @PostMapping("/{notificationId}/read")
    public NotificationView markRead(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID notificationId
    ) {
        return notificationService.markRead(principal.userId(), notificationId);
    }

    @PostMapping("/read-all")
    public ResponseEntity<Void> markAllRead(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        notificationService.markAllRead(principal.userId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/preferences")
    public NotificationPreferencesDto getPreferences(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return notificationService.getPreferences(principal.userId());
    }

    @PutMapping("/preferences")
    public NotificationPreferencesDto updatePreferences(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody UpdateNotificationPreferencesRequest request
    ) {
        return notificationService.updatePreferences(principal.userId(), request);
    }
}
