package com.nearmefriends.api.friendship;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.friendship.FriendshipDtos.FriendRequestView;
import com.nearmefriends.api.friendship.FriendshipDtos.FriendSummary;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipState;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipStatusResponse;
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

@WebMvcTest(FriendshipController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class FriendshipControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private FriendshipService friendshipService;

    @Test
    void endpointsRequireAuthenticationAndCsrf() throws Exception {
        UUID targetId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/friends"))
            .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/friend-requests/received"))
            .andExpect(status().isUnauthorized());

        String jwt = jwtService.generateAccessToken(UUID.randomUUID(), "aarav@example.com", List.of("ROLE_USER"));
        mockMvc.perform(
                post("/api/v1/friend-requests")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"targetUserId\":\"" + targetId + "\"}")
            )
            .andExpect(status().isForbidden());
    }

    @Test
    void friendRequestsAndFriendsFlowWorksWhenAuthenticated() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        FriendRequestView pendingView = new FriendRequestView(
            requestId, targetId, "Diya", null, null, "Bengaluru", FriendRequestStatus.PENDING, Instant.now()
        );
        FriendRequestView acceptedView = new FriendRequestView(
            requestId, targetId, "Diya", null, null, "Bengaluru", FriendRequestStatus.ACCEPTED, Instant.now()
        );
        FriendSummary friendSummary = new FriendSummary(
            targetId, "Diya", null, null, "Bengaluru", "Indiranagar", Instant.now()
        );

        when(friendshipService.sendRequest(userId, targetId)).thenReturn(pendingView);
        when(friendshipService.listSentRequests(userId)).thenReturn(List.of(pendingView));
        when(friendshipService.listReceivedRequests(userId)).thenReturn(List.of(pendingView));
        when(friendshipService.acceptRequest(userId, requestId)).thenReturn(acceptedView);
        when(friendshipService.listFriends(userId)).thenReturn(List.of(friendSummary));
        when(friendshipService.listMutualFriends(userId, targetId)).thenReturn(List.of(friendSummary));
        when(friendshipService.getRelationshipStatus(userId, targetId))
            .thenReturn(new RelationshipStatusResponse(targetId, RelationshipState.FRIENDS, null));

        mockMvc.perform(
                post("/api/v1/friend-requests")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"targetUserId\":\"" + targetId + "\"}")
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.requestId").value(requestId.toString()))
            .andExpect(jsonPath("$.status").value("PENDING"));

        mockMvc.perform(
                get("/api/v1/friend-requests/sent")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].displayName").value("Diya"));

        mockMvc.perform(
                get("/api/v1/friend-requests/received")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].requestId").value(requestId.toString()));

        mockMvc.perform(
                post("/api/v1/friend-requests/" + requestId + "/accept")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ACCEPTED"));

        mockMvc.perform(
                get("/api/v1/friends")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].userId").value(targetId.toString()));

        mockMvc.perform(
                get("/api/v1/friends/mutual/" + targetId)
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].areaLabel").value("Indiranagar"));

        mockMvc.perform(
                get("/api/v1/friends/status/" + targetId)
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("FRIENDS"));

        mockMvc.perform(
                delete("/api/v1/friend-requests/" + requestId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(friendshipService).cancelRequest(userId, requestId);

        mockMvc.perform(
                delete("/api/v1/friends/" + targetId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(friendshipService).removeFriend(userId, targetId);
    }
}
