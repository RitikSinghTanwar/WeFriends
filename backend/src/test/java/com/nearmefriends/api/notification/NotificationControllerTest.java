package com.nearmefriends.api.notification;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.notification.NotificationDtos.NotificationPageResponse;
import com.nearmefriends.api.notification.NotificationDtos.NotificationPreferencesDto;
import com.nearmefriends.api.notification.NotificationDtos.NotificationUnreadCountResponse;
import com.nearmefriends.api.notification.NotificationDtos.NotificationView;
import com.nearmefriends.api.notification.NotificationDtos.UpdateNotificationPreferencesRequest;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.JwtAuthenticationFilter;
import com.nearmefriends.api.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(NotificationController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class NotificationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private NotificationService notificationService;

    @Test
    void endpointsRequireAuthenticationAndCsrf() throws Exception {
        mockMvc.perform(get("/api/v1/notifications"))
            .andExpect(status().isUnauthorized());

        String jwt = jwtService.generateAccessToken(UUID.randomUUID(), "aarav@example.com", List.of("ROLE_USER"));
        mockMvc.perform(
                post("/api/v1/notifications/read-all")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isForbidden());
    }

    @Test
    void notificationEndpointsWorkWhenAuthenticated() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID actorId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        NotificationView view = new NotificationView(
            notifId,
            NotificationType.FRIEND_REQUEST,
            actorId,
            "Diya",
            null,
            "FRIEND_REQUEST",
            UUID.randomUUID(),
            "New friend request",
            "Sent you a friend request.",
            false,
            null,
            Instant.now()
        );
        NotificationView readView = new NotificationView(
            notifId,
            NotificationType.FRIEND_REQUEST,
            actorId,
            "Diya",
            null,
            "FRIEND_REQUEST",
            view.referenceId(),
            "New friend request",
            "Sent you a friend request.",
            true,
            Instant.now(),
            view.createdAt()
        );

        when(notificationService.listNotifications(userId, 0, 20))
            .thenReturn(new NotificationPageResponse(List.of(view), 0, 20, false, 1));
        when(notificationService.getUnreadCount(userId)).thenReturn(new NotificationUnreadCountResponse(1));
        when(notificationService.markRead(userId, notifId)).thenReturn(readView);
        when(notificationService.getPreferences(userId))
            .thenReturn(new NotificationPreferencesDto(true, true, true, false));
        when(notificationService.updatePreferences(
            userId,
            new UpdateNotificationPreferencesRequest(true, false, true, false)
        )).thenReturn(new NotificationPreferencesDto(true, false, true, false));

        mockMvc.perform(
                get("/api/v1/notifications")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.unreadCount").value(1))
            .andExpect(jsonPath("$.items[0].actorDisplayName").value("Diya"));

        mockMvc.perform(
                get("/api/v1/notifications/unread-count")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.unreadCount").value(1));

        mockMvc.perform(
                post("/api/v1/notifications/" + notifId + "/read")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.read").value(true));

        mockMvc.perform(
                post("/api/v1/notifications/read-all")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(notificationService).markAllRead(userId);

        mockMvc.perform(
                put("/api/v1/notifications/preferences")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"friendRequests\":true,\"messages\":false,\"postActivity\":true,\"pushEnabled\":false}")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.messages").value(false));
    }
}
