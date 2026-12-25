package com.nearmefriends.api.security;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.config.AuthProperties;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.access.AccessDeniedException;

@ExtendWith(MockitoExtension.class)
class WebSocketAuthChannelInterceptorTest {

    @Mock
    private ConversationMembershipChecker membershipChecker;

    @Mock
    private MessageChannel channel;

    private JwtService jwtService;
    private WebSocketAuthChannelInterceptor interceptor;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(
            new AuthProperties(
                "test-secret-near-me-friends-websocket-jwt-signing-key-64-bytes-long-2026",
                15,
                7,
                false,
                true
            ),
            new MockEnvironment()
        );
        jwtService.init();
        interceptor = new WebSocketAuthChannelInterceptor(jwtService, membershipChecker);
    }

    @Test
    void connectRequiresAuthenticationAndAcceptsBearerOrPrincipal() {
        Message<?> unauthenticated = stompFrame(StompCommand.CONNECT, null, null);
        assertThrows(AccessDeniedException.class, () -> interceptor.preSend(unauthenticated, channel));

        UUID userId = UUID.randomUUID();
        AuthenticatedUser user = new AuthenticatedUser(userId, "aarav@example.com", List.of("ROLE_USER"));
        Message<?> withPrincipal = stompFrame(StompCommand.CONNECT, null, user);
        assertDoesNotThrow(() -> interceptor.preSend(withPrincipal, channel));

        String token = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.addNativeHeader("Authorization", "Bearer " + token);
        accessor.setLeaveMutable(true);
        Message<?> withBearer = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
        Message<?> result = interceptor.preSend(withBearer, channel);
        StompHeaderAccessor out = StompHeaderAccessor.wrap(result);
        assertEquals(userId.toString(), out.getUser().getName());
    }

    @Test
    void nonMembersCannotSubscribeOrSendToConversation() {
        UUID memberId = UUID.randomUUID();
        UUID outsiderId = UUID.randomUUID();
        UUID conversationId = UUID.randomUUID();

        AuthenticatedUser member = new AuthenticatedUser(memberId, "member@example.com", List.of("ROLE_USER"));
        AuthenticatedUser outsider = new AuthenticatedUser(outsiderId, "outsider@example.com", List.of("ROLE_USER"));

        when(membershipChecker.isMember(memberId, conversationId)).thenReturn(true);
        when(membershipChecker.isMember(outsiderId, conversationId)).thenReturn(false);

        String topic = "/topic/conversations/" + conversationId;
        String sendDest = "/app/conversations/" + conversationId + "/send";
        String typingDest = "/app/conversations/" + conversationId + "/typing";
        String callDest = "/app/conversations/" + conversationId + "/call";

        assertDoesNotThrow(() -> interceptor.preSend(stompFrame(StompCommand.SUBSCRIBE, topic, member), channel));
        assertDoesNotThrow(() -> interceptor.preSend(stompFrame(StompCommand.SEND, sendDest, member), channel));
        assertDoesNotThrow(() -> interceptor.preSend(stompFrame(StompCommand.SEND, typingDest, member), channel));
        assertDoesNotThrow(() -> interceptor.preSend(stompFrame(StompCommand.SEND, callDest, member), channel));
        assertDoesNotThrow(() -> interceptor.preSend(
            stompFrame(StompCommand.SUBSCRIBE, "/user/queue/conversations", outsider),
            channel
        ));
        assertDoesNotThrow(() -> interceptor.preSend(
            stompFrame(StompCommand.SUBSCRIBE, "/user/queue/relationships", outsider),
            channel
        ));
        assertDoesNotThrow(() -> interceptor.preSend(
            stompFrame(StompCommand.SUBSCRIBE, "/user/queue/calls", outsider),
            channel
        ));
        assertDoesNotThrow(() -> interceptor.preSend(
            stompFrame(StompCommand.SUBSCRIBE, "/user/queue/sketch-match", outsider),
            channel
        ));
        assertDoesNotThrow(() -> interceptor.preSend(
            stompFrame(StompCommand.SUBSCRIBE, "/topic/profile-updates", outsider),
            channel
        ));
        assertDoesNotThrow(() -> interceptor.preSend(
            stompFrame(StompCommand.SEND, "/app/sketch-matches/" + conversationId + "/stroke", outsider),
            channel
        ));

        assertThrows(
            AccessDeniedException.class,
            () -> interceptor.preSend(stompFrame(StompCommand.SUBSCRIBE, topic, outsider), channel)
        );
        assertThrows(
            AccessDeniedException.class,
            () -> interceptor.preSend(stompFrame(StompCommand.SEND, sendDest, outsider), channel)
        );
        assertThrows(
            AccessDeniedException.class,
            () -> interceptor.preSend(stompFrame(StompCommand.SEND, typingDest, outsider), channel)
        );
        assertThrows(
            AccessDeniedException.class,
            () -> interceptor.preSend(stompFrame(StompCommand.SEND, callDest, outsider), channel)
        );
        assertThrows(
            AccessDeniedException.class,
            () -> interceptor.preSend(stompFrame(StompCommand.SUBSCRIBE, "/topic/conversations/*", outsider), channel)
        );
    }

    private static Message<byte[]> stompFrame(
        StompCommand command,
        String destination,
        AuthenticatedUser user
    ) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        if (destination != null) {
            accessor.setDestination(destination);
        }
        if (user != null) {
            accessor.setUser(user);
        }
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}
