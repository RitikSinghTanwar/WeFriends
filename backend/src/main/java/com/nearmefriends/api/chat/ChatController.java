package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.ConversationSummary;
import com.nearmefriends.api.chat.ChatDtos.MessagePageResponse;
import com.nearmefriends.api.chat.ChatDtos.MessageView;
import com.nearmefriends.api.chat.ChatDtos.SendMessageRequest;
import com.nearmefriends.api.chat.ChatDtos.StartConversationRequest;
import com.nearmefriends.api.chat.ChatDtos.TypingSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.UnreadCountResponse;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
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

    private final ChatService chatService;

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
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

    @PostMapping("/{conversationId}/typing")
    public ResponseEntity<Void> sendTyping(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @RequestBody(required = false) TypingSignalRequest request
    ) {
        chatService.sendTyping(principal.userId(), conversationId, request != null && request.typing());
        return ResponseEntity.noContent().build();
    }
}
