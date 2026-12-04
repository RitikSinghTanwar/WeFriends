package com.nearmefriends.api.chat;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.chat.ChatDtos.ChatPeerSummary;
import com.nearmefriends.api.chat.ChatDtos.ConversationSummary;
import com.nearmefriends.api.chat.ChatDtos.MessagePageResponse;
import com.nearmefriends.api.chat.ChatDtos.MessageView;
import com.nearmefriends.api.chat.ChatDtos.UnreadCountResponse;
import com.nearmefriends.api.chat.ConversationRequestStatus;
import com.nearmefriends.api.config.SecurityConfig;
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

@WebMvcTest(ChatController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class ChatControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private ChatService chatService;

    @Test
    void endpointsRequireAuthenticationAndCsrf() throws Exception {
        UUID peerId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/conversations"))
            .andExpect(status().isUnauthorized());

        String jwt = jwtService.generateAccessToken(UUID.randomUUID(), "aarav@example.com", List.of("ROLE_USER"));
        mockMvc.perform(
                post("/api/v1/conversations")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"targetUserId\":\"" + peerId + "\"}")
            )
            .andExpect(status().isForbidden());
    }

    @Test
    void chatRestEndpointsWorkWhenAuthenticated() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID peerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        ConversationSummary summary = new ConversationSummary(
            convId,
            new ChatPeerSummary(peerId, "Diya", null, null, true),
            "Hey!",
            Instant.now(),
            1
        );
        MessageView msgView = new MessageView(
            msgId, convId, userId, "Hello!", MessageStatus.SENT, null, null, Instant.now()
        );

        when(chatService.startOrGetDirectConversation(userId, peerId)).thenReturn(summary);
        when(chatService.listConversations(userId)).thenReturn(List.of(summary));
        when(chatService.getTotalUnreadCount(userId)).thenReturn(new UnreadCountResponse(1));
        when(chatService.getMessages(userId, convId, 0, 30))
            .thenReturn(new MessagePageResponse(List.of(msgView), 0, 30, false));
        when(chatService.sendMessage(userId, convId, "Hello!")).thenReturn(msgView);

        mockMvc.perform(
                post("/api/v1/conversations")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"targetUserId\":\"" + peerId + "\"}")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(convId.toString()))
            .andExpect(jsonPath("$.peer.displayName").value("Diya"));

        mockMvc.perform(
                get("/api/v1/conversations")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].unreadCount").value(1));

        mockMvc.perform(
                get("/api/v1/conversations/unread-count")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.unreadCount").value(1));

        mockMvc.perform(
                get("/api/v1/conversations/" + convId + "/messages")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].body").value("Hello!"));

        mockMvc.perform(
                post("/api/v1/conversations/" + convId + "/messages")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"body\":\"Hello!\"}")
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").value(msgId.toString()));

        mockMvc.perform(
                post("/api/v1/conversations/" + convId + "/read")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(chatService).markRead(userId, convId);

        mockMvc.perform(
                get("/api/v1/conversations/ice-servers")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.iceServers[0].urls[0]").exists());

        mockMvc.perform(
                post("/api/v1/conversations/" + convId + "/call")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"callId\":\"c1\",\"signalType\":\"HANGUP\",\"mediaType\":\"AUDIO\"}")
            )
            .andExpect(status().isNoContent());
        verify(chatService).sendCallSignal(eq(userId), eq(convId), any());

        ConversationSummary acceptedSummary = new ConversationSummary(
            convId,
            new ChatPeerSummary(peerId, "Diya", null, null, true),
            "Hey!",
            Instant.now(),
            0,
            ConversationRequestStatus.ACCEPTED,
            peerId
        );
        when(chatService.acceptMessageRequest(userId, convId)).thenReturn(acceptedSummary);

        mockMvc.perform(
                post("/api/v1/conversations/" + convId + "/accept")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.requestStatus").value("ACCEPTED"));

        mockMvc.perform(
                post("/api/v1/conversations/" + convId + "/reject")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(chatService).rejectMessageRequest(userId, convId);
    }
}
