package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.ConversationSummary;
import com.nearmefriends.api.chat.ChatDtos.CreateGroupConversationRequest;
import com.nearmefriends.api.chat.ChatDtos.IceServerConfig;
import com.nearmefriends.api.chat.ChatDtos.IceServersResponse;
import com.nearmefriends.api.chat.ChatDtos.MessagePageResponse;
import com.nearmefriends.api.chat.ChatDtos.MessageReactionRequest;
import com.nearmefriends.api.chat.ChatDtos.MessageView;
import com.nearmefriends.api.chat.ChatDtos.SendMessageRequest;
import com.nearmefriends.api.chat.ChatDtos.StartConversationRequest;
import com.nearmefriends.api.chat.ChatDtos.TypingSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.UnreadCountResponse;
import com.nearmefriends.api.config.CallProperties;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/conversations")
public class ChatController {

    private static final List<String> DEFAULT_OPEN_STUN_URLS = List.of(
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
        "stun:stun.cloudflare.com:3478"
    );

    private final ChatService chatService;
    private final CallProperties callProperties;

    public ChatController(ChatService chatService, @Autowired(required = false) CallProperties callProperties) {
        this.chatService = chatService;
        this.callProperties = callProperties;
    }

    @GetMapping
    public List<ConversationSummary> listConversations(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return chatService.listConversations(principal.userId());
    }

    @GetMapping("/unread-count")
    public UnreadCountResponse getUnreadCount(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return chatService.getTotalUnreadCount(principal.userId());
    }

    @PostMapping
    public ConversationSummary startOrGetConversation(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody StartConversationRequest request
    ) {
        return chatService.startOrGetDirectConversation(principal.userId(), request.targetUserId());
    }

    @PostMapping("/groups")
    public ResponseEntity<ConversationSummary> createGroupConversation(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreateGroupConversationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(chatService.createGroupConversation(principal.userId(), request));
    }

    @GetMapping("/{conversationId}/messages")
    public MessagePageResponse getMessages(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "30") int size
    ) {
        return chatService.getMessages(principal.userId(), conversationId, page, size);
    }

    @PostMapping("/{conversationId}/messages")
    public ResponseEntity<MessageView> sendMessage(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody SendMessageRequest request
    ) {
        MessageView sent = request.replyToMessageId() != null
            ? chatService.sendMessage(principal.userId(), conversationId, request.body(), request.replyToMessageId())
            : chatService.sendMessage(principal.userId(), conversationId, request.body());
        return ResponseEntity.status(HttpStatus.CREATED).body(sent);
    }

    @PostMapping("/{conversationId}/messages/{messageId}/reactions")
    public MessageView toggleMessageReaction(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID messageId,
        @Valid @RequestBody MessageReactionRequest request
    ) {
        return chatService.toggleMessageReaction(
            principal.userId(),
            conversationId,
            messageId,
            request.emoji()
        );
    }

    @PostMapping("/{conversationId}/delivered")
    public ResponseEntity<Void> markDelivered(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId
    ) {
        chatService.markDelivered(principal.userId(), conversationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/read")
    public ResponseEntity<Void> markRead(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId
    ) {
        chatService.markRead(principal.userId(), conversationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/accept")
    public ConversationSummary acceptMessageRequest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId
    ) {
        return chatService.acceptMessageRequest(principal.userId(), conversationId);
    }

    @PostMapping("/{conversationId}/reject")
    public ResponseEntity<Void> rejectMessageRequest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId
    ) {
        chatService.rejectMessageRequest(principal.userId(), conversationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/typing")
    public ResponseEntity<Void> sendTyping(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @RequestBody(required = false) TypingSignalRequest request
    ) {
        chatService.sendTyping(principal.userId(), conversationId, request != null && request.typing());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{conversationId}/call")
    public ResponseEntity<Void> sendCallSignal(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody CallSignalRequest request
    ) {
        chatService.sendCallSignal(principal.userId(), conversationId, request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/ice-servers")
    public IceServersResponse getIceServers() {
        List<IceServerConfig> servers = new ArrayList<>();
        List<String> stunUrls = callProperties != null && callProperties.stunUrls() != null
            ? callProperties.stunUrls().stream().filter(u -> u != null && !u.isBlank()).toList()
            : List.of();
        servers.add(new IceServerConfig(
            stunUrls.isEmpty() ? DEFAULT_OPEN_STUN_URLS : stunUrls,
            null,
            null
        ));

        if (callProperties != null && callProperties.turnUrls() != null) {
            List<String> turnUrls = callProperties.turnUrls().stream()
                .filter(u -> u != null && !u.isBlank())
                .toList();
            if (!turnUrls.isEmpty()) {
                servers.add(new IceServerConfig(
                    turnUrls,
                    callProperties.turnUsername(),
                    callProperties.turnCredential()
                ));
            }
        }
        return new IceServersResponse(servers);
    }
}
