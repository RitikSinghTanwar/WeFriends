package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.AddGroupMembersRequest;
import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.ConversationSummary;
import com.nearmefriends.api.chat.ChatDtos.CreateGroupConversationRequest;
import com.nearmefriends.api.chat.ChatDtos.CreatePollRequest;
import com.nearmefriends.api.chat.ChatDtos.GroupAvatarPresetRequest;
import com.nearmefriends.api.chat.ChatDtos.IceServerConfig;
import com.nearmefriends.api.chat.ChatDtos.IceServersResponse;
import com.nearmefriends.api.chat.ChatDtos.KlipyStickerSearchResponse;
import com.nearmefriends.api.chat.ChatDtos.MessagePageResponse;
import com.nearmefriends.api.chat.ChatDtos.MessageReactionRequest;
import com.nearmefriends.api.chat.ChatDtos.MessageView;
import com.nearmefriends.api.chat.ChatDtos.SafeSpotsResponse;
import com.nearmefriends.api.chat.ChatDtos.SendDoodleRequest;
import com.nearmefriends.api.chat.ChatDtos.SendMessageRequest;
import com.nearmefriends.api.chat.ChatDtos.SendStickerRequest;
import com.nearmefriends.api.chat.ChatDtos.ShareLocationRequest;
import com.nearmefriends.api.chat.ChatDtos.StartConversationRequest;
import com.nearmefriends.api.chat.ChatDtos.TypingSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.UnreadCountResponse;
import com.nearmefriends.api.chat.ChatDtos.UpdateGroupMemberRoleRequest;
import com.nearmefriends.api.chat.ChatDtos.UpdateGroupSettingsRequest;
import com.nearmefriends.api.chat.ChatDtos.UpdateLocationRequest;
import com.nearmefriends.api.chat.ChatDtos.ViewOncePhotoResponse;
import com.nearmefriends.api.chat.ChatDtos.VotePollRequest;
import com.nearmefriends.api.config.CallProperties;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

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
    private final KlipyStickerService klipyStickerService;
    private final SafeSpotService safeSpotService;

    public ChatController(
        ChatService chatService,
        @Autowired(required = false) CallProperties callProperties,
        @Autowired(required = false) KlipyStickerService klipyStickerService
    ) {
        this(chatService, callProperties, klipyStickerService, null);
    }

    @Autowired
    public ChatController(
        ChatService chatService,
        @Autowired(required = false) CallProperties callProperties,
        @Autowired(required = false) KlipyStickerService klipyStickerService,
        @Autowired(required = false) SafeSpotService safeSpotService
    ) {
        this.chatService = chatService;
        this.callProperties = callProperties;
        this.klipyStickerService = klipyStickerService;
        this.safeSpotService = safeSpotService;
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

    @PatchMapping("/{conversationId}/group")
    public ConversationSummary updateGroupSettings(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody UpdateGroupSettingsRequest request
    ) {
        return chatService.updateGroupSettings(principal.userId(), conversationId, request);
    }

    @PostMapping(value = "/{conversationId}/group/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ConversationSummary uploadGroupPhoto(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @RequestParam("file") MultipartFile file
    ) {
        return chatService.updateGroupPhoto(principal.userId(), conversationId, file);
    }

    @PutMapping("/{conversationId}/group/avatar-preset")
    public ConversationSummary selectGroupAvatarPreset(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody GroupAvatarPresetRequest request
    ) {
        return chatService.selectGroupAvatarPreset(principal.userId(), conversationId, request);
    }

    @DeleteMapping("/{conversationId}/group/photo")
    public ConversationSummary deleteGroupPhoto(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId
    ) {
        return chatService.deleteGroupPhoto(principal.userId(), conversationId);
    }

    @PostMapping("/{conversationId}/group/members")
    public ConversationSummary addGroupMembers(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody AddGroupMembersRequest request
    ) {
        return chatService.addGroupMembers(principal.userId(), conversationId, request);
    }

    @DeleteMapping("/{conversationId}/group/members/{memberId}")
    public ResponseEntity<Void> removeGroupMember(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID memberId
    ) {
        chatService.removeGroupMember(principal.userId(), conversationId, memberId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{conversationId}/group/members/{memberId}/role")
    public ConversationSummary updateGroupMemberRole(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID memberId,
        @Valid @RequestBody UpdateGroupMemberRoleRequest request
    ) {
        return chatService.updateGroupMemberRole(principal.userId(), conversationId, memberId, request);
    }

    @PostMapping("/{conversationId}/polls")
    public ResponseEntity<MessageView> createPoll(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody CreatePollRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(chatService.createPoll(principal.userId(), conversationId, request));
    }

    @PostMapping("/{conversationId}/polls/{pollId}/vote")
    public MessageView votePoll(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID pollId,
        @Valid @RequestBody VotePollRequest request
    ) {
        return chatService.votePoll(principal.userId(), conversationId, pollId, request);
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

    @DeleteMapping("/{conversationId}/messages/{messageId}")
    public MessageView deleteMessage(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID messageId
    ) {
        return chatService.deleteMessage(principal.userId(), conversationId, messageId);
    }

    @PostMapping("/{conversationId}/stickers")
    public ResponseEntity<MessageView> sendSticker(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody SendStickerRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(chatService.sendSticker(principal.userId(), conversationId, request));
    }

    @PostMapping("/{conversationId}/doodles")
    public ResponseEntity<MessageView> sendDoodle(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody SendDoodleRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(chatService.sendDoodle(principal.userId(), conversationId, request));
    }

    @PostMapping("/{conversationId}/safe-spots")
    public SafeSpotsResponse suggestSafeSpots(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId
    ) {
        UUID peerId = chatService.resolvePeerIdForSafeSpots(principal.userId(), conversationId);
        if (safeSpotService == null) {
            return new SafeSpotsResponse(12.9716, 77.5946, List.of());
        }
        return safeSpotService.suggestMidpointSafeSpots(principal.userId(), peerId);
    }

    @PostMapping(value = "/{conversationId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<MessageView> sendAttachment(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @RequestParam("file") MultipartFile file,
        @RequestParam(defaultValue = "false") boolean imageOnly,
        @RequestParam(defaultValue = "false") boolean viewOnce,
        @RequestParam(required = false) String caption
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(chatService.sendAttachment(principal.userId(), conversationId, file, imageOnly, viewOnce, caption));
    }

    @PostMapping("/{conversationId}/messages/{messageId}/view-once")
    public ViewOncePhotoResponse openViewOncePhoto(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID messageId
    ) {
        return chatService.openViewOncePhoto(principal.userId(), conversationId, messageId);
    }

    @PostMapping("/{conversationId}/location")
    public ResponseEntity<MessageView> shareLiveLocation(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @Valid @RequestBody ShareLocationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(chatService.shareLiveLocation(principal.userId(), conversationId, request));
    }

    @PatchMapping("/{conversationId}/location/{messageId}")
    public MessageView updateLiveLocation(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID conversationId,
        @PathVariable UUID messageId,
        @RequestBody(required = false) UpdateLocationRequest request
    ) {
        return chatService.updateLiveLocation(principal.userId(), conversationId, messageId, request);
    }

    @GetMapping("/stickers/klipy")
    public KlipyStickerSearchResponse searchKlipyStickers(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(required = false) String q,
        @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "24") int perPage
    ) {
        if (klipyStickerService == null) {
            return new KlipyStickerSearchResponse(false, List.of(), false);
        }
        return klipyStickerService.searchStickers(principal.userId(), q, page, perPage);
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
