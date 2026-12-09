package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.CallMediaType;
import com.nearmefriends.api.chat.ChatDtos.CallSignalEvent;
import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.CallSignalType;
import com.nearmefriends.api.chat.ChatDtos.ChatPeerSummary;
import com.nearmefriends.api.chat.ChatDtos.ChatStreamEvent;
import com.nearmefriends.api.chat.ChatDtos.ConversationSummary;
import com.nearmefriends.api.chat.ChatDtos.MessagePageResponse;
import com.nearmefriends.api.chat.ChatDtos.MessageView;
import com.nearmefriends.api.chat.ChatDtos.ReplyPreview;
import com.nearmefriends.api.chat.ChatDtos.UnreadCountResponse;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.ReactionUtils;
import com.nearmefriends.api.common.ReactionUtils.RawReaction;
import com.nearmefriends.api.common.ReactionUtils.ReactionBadge;
import com.nearmefriends.api.common.SocialEvents.DirectMessageSentEvent;
import com.nearmefriends.api.common.TransactionAfterCommit;
import com.nearmefriends.api.profile.MessagePolicy;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.security.WebSocketPresenceService;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class ChatService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_MESSAGE_LENGTH = 2000;

    private final ConversationRepository conversationRepository;
    private final ConversationMemberRepository memberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final MediaStorageService mediaStorageService;
    private final WebSocketPresenceService presenceService;
    private final SimpMessagingTemplate messagingTemplate;
    private final ApplicationEventPublisher eventPublisher;
    private final ChatMessageReactionRepository messageReactionRepository;

    public ChatService(
        ConversationRepository conversationRepository,
        ConversationMemberRepository memberRepository,
        ChatMessageRepository messageRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        WebSocketPresenceService presenceService,
        SimpMessagingTemplate messagingTemplate,
        ApplicationEventPublisher eventPublisher
    ) {
        this(
            conversationRepository,
            memberRepository,
            messageRepository,
            userRepository,
            profileRepository,
            privacyRepository,
            relationshipAccessLookup,
            mediaStorageService,
            presenceService,
            messagingTemplate,
            eventPublisher,
            null
        );
    }

    @Autowired
    public ChatService(
        ConversationRepository conversationRepository,
        ConversationMemberRepository memberRepository,
        ChatMessageRepository messageRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        WebSocketPresenceService presenceService,
        SimpMessagingTemplate messagingTemplate,
        ApplicationEventPublisher eventPublisher,
        @Autowired(required = false) ChatMessageReactionRepository messageReactionRepository
    ) {
        this.conversationRepository = conversationRepository;
        this.memberRepository = memberRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.mediaStorageService = mediaStorageService;
        this.presenceService = presenceService;
        this.messagingTemplate = messagingTemplate;
        this.eventPublisher = eventPublisher;
        this.messageReactionRepository = messageReactionRepository;
    }

    @Transactional
    public ConversationSummary startOrGetDirectConversation(UUID actorId, UUID targetUserId) {
        if (actorId.equals(targetUserId)) {
            throw new BadRequestException("Cannot start a conversation with yourself");
        }
        User target = findActiveUserOrThrow(targetUserId);
        enforceCanMessage(actorId, targetUserId);

        String pairKey = Conversation.directPairKey(actorId, targetUserId);
        boolean friends = relationshipAccessLookup.areFriends(actorId, targetUserId);
        PrivacySettings targetPrivacy = privacyRepository.findById(targetUserId).orElse(null);
        MessagePolicy targetPolicy = targetPrivacy != null
            ? targetPrivacy.getMessagePolicy()
            : MessagePolicy.FRIENDS_ONLY;
        boolean requiresRequest = !friends && targetPolicy == MessagePolicy.FRIENDS_ONLY;

        Conversation conversation = conversationRepository.findByDirectPairKey(pairKey)
            .orElseGet(() -> createDirectConversation(actorId, targetUserId, pairKey, requiresRequest));

        if (friends && conversation.getRequestStatus() != ConversationRequestStatus.ACCEPTED) {
            conversation.setRequestStatus(ConversationRequestStatus.ACCEPTED);
            conversation.setRequestedByUserId(null);
            conversation = conversationRepository.save(conversation);
        } else if (requiresRequest
            && conversation.getLastMessageAt() == null
            && conversation.getRequestStatus() == ConversationRequestStatus.ACCEPTED
            && conversation.getRequestedByUserId() == null) {
            conversation.setRequestStatus(ConversationRequestStatus.PENDING);
            conversation.setRequestedByUserId(actorId);
            conversation = conversationRepository.save(conversation);
        }

        UserProfile targetProfile = profileRepository.findById(targetUserId).orElse(null);
        List<ChatMessage> latest = messageRepository.findLatestByConversationIds(List.of(conversation.getId()));
        ChatMessage lastMsg = latest.isEmpty() ? null : latest.get(0);
        long unread = unreadMapForConversations(List.of(conversation.getId()), actorId)
            .getOrDefault(conversation.getId(), 0L);

        return toConversationSummary(conversation, target, targetProfile, targetPrivacy, lastMsg, unread, friends);
    }

    @Transactional(readOnly = true)
    public List<ConversationSummary> listConversations(UUID viewerId) {
        List<Conversation> conversations = conversationRepository.findAllForUserOrderByActivityDesc(viewerId);
        if (conversations.isEmpty()) {
            return List.of();
        }
        List<UUID> convIds = conversations.stream().map(Conversation::getId).toList();
        Map<UUID, UUID> peerByConv = new HashMap<>();
        for (ConversationMember member : memberRepository.findByIdConversationIdIn(convIds)) {
            if (!member.getId().userId().equals(viewerId)) {
                peerByConv.put(member.getId().conversationId(), member.getId().userId());
            }
        }

        List<UUID> peerIds = peerByConv.values().stream().distinct().toList();
        Map<UUID, User> users = peerIds.isEmpty()
            ? Map.of()
            : userRepository.findAllById(peerIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = peerIds.isEmpty()
            ? Map.of()
            : profileRepository.findAllById(peerIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, PrivacySettings> privacies = peerIds.isEmpty()
            ? Map.of()
            : privacyRepository.findAllById(peerIds).stream()
                .collect(Collectors.toMap(PrivacySettings::getUserId, Function.identity()));
        Map<UUID, ChatMessage> latestByConv = messageRepository.findLatestByConversationIds(convIds).stream()
            .collect(Collectors.toMap(ChatMessage::getConversationId, Function.identity(), (a, b) -> a));
        Map<UUID, Long> unreadByConv = unreadMapForConversations(convIds, viewerId);

        return conversations.stream()
            .filter(conv -> {
                UUID peerId = peerByConv.get(conv.getId());
                if (peerId == null) return false;
                User peer = users.get(peerId);
                if (peer == null || peer.getStatus() != UserStatus.ACTIVE
                    || relationshipAccessLookup.isBlockedEitherWay(viewerId, peerId)) {
                    return false;
                }
                boolean friends = relationshipAccessLookup.areFriends(viewerId, peerId);
                return friends
                    || conv.getRequestStatus() != ConversationRequestStatus.REJECTED
                    || viewerId.equals(conv.getRequestedByUserId());
            })
            .map(conv -> {
                UUID peerId = peerByConv.get(conv.getId());
                boolean friends = relationshipAccessLookup.areFriends(viewerId, peerId);
                return toConversationSummary(
                    conv,
                    users.get(peerId),
                    profiles.get(peerId),
                    privacies.get(peerId),
                    latestByConv.get(conv.getId()),
                    unreadByConv.getOrDefault(conv.getId(), 0L),
                    friends
                );
            })
            .toList();
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse getTotalUnreadCount(UUID viewerId) {
        long total = listConversations(viewerId).stream()
            .filter(summary -> summary.requestStatus() == ConversationRequestStatus.ACCEPTED)
            .mapToLong(ConversationSummary::unreadCount)
            .sum();
        return new UnreadCountResponse(total);
    }

    @Transactional(readOnly = true)
    public MessagePageResponse getMessages(UUID viewerId, UUID conversationId, int page, int size) {
        verifyMembershipAndPeerAccess(viewerId, conversationId);
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Page<ChatMessage> result = messageRepository.findByConversationIdOrderByCreatedAtDesc(
            conversationId,
            PageRequest.of(clampedPage, clampedSize)
        );
        List<ChatMessage> content = result.getContent();
        List<UUID> replyIds = content.stream()
            .map(ChatMessage::getReplyToMessageId)
            .filter(id -> id != null)
            .distinct()
            .toList();
        Map<UUID, ChatMessage> replyById = replyIds.isEmpty()
            ? Map.of()
            : messageRepository.findAllById(replyIds).stream()
                .filter(m -> conversationId.equals(m.getConversationId()))
                .collect(Collectors.toMap(ChatMessage::getId, Function.identity()));
        Map<UUID, List<ReactionBadge>> reactionsByMessage = loadReactionsByMessageIds(
            content.stream().map(ChatMessage::getId).toList(),
            viewerId
        );
        List<MessageView> items = content.stream()
            .map(msg -> {
                UUID replyId = msg.getReplyToMessageId();
                return toMessageView(
                    msg,
                    replyId != null ? replyById.get(replyId) : null,
                    reactionsByMessage.getOrDefault(msg.getId(), List.of())
                );
            })
            .toList();
        return new MessagePageResponse(items, clampedPage, clampedSize, result.hasNext());
    }

    @Transactional
    public MessageView toggleMessageReaction(
        UUID actorId,
        UUID conversationId,
        UUID messageId,
        String rawEmoji
    ) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        if (conversation.getRequestStatus() == ConversationRequestStatus.REJECTED) {
            throw new ForbiddenException("Cannot react to messages in a declined conversation");
        }
        String emoji = ReactionUtils.normalizeEmoji(rawEmoji);
        ChatMessage message = messageRepository.findById(messageId)
            .filter(m -> conversationId.equals(m.getConversationId()))
            .orElseThrow(() -> new NotFoundException("Message not found in this conversation"));

        if (messageReactionRepository != null) {
            ChatMessageReactionId reactionId = new ChatMessageReactionId(messageId, actorId);
            ChatMessageReaction existing = messageReactionRepository.findById(reactionId).orElse(null);
            if (existing != null && emoji.equals(existing.getEmoji())) {
                messageReactionRepository.delete(existing);
            } else {
                ChatMessageReaction reaction = existing != null ? existing : new ChatMessageReaction();
                reaction.setId(reactionId);
                reaction.setEmoji(emoji);
                messageReactionRepository.save(reaction);
            }
        }

        ChatMessage repliedMessage = message.getReplyToMessageId() != null
            ? messageRepository.findById(message.getReplyToMessageId()).orElse(null)
            : null;
        List<ReactionBadge> updatedReactions = loadReactionsByMessageIds(List.of(messageId), actorId)
            .getOrDefault(messageId, List.of());
        MessageView view = toMessageView(message, repliedMessage, updatedReactions);
        ChatStreamEvent reactionEvent = new ChatStreamEvent(
            "REACTION",
            conversationId,
            actorId,
            view,
            null,
            Instant.now()
        );
        messagingTemplate.convertAndSend("/topic/conversations/" + conversationId, reactionEvent);
        messagingTemplate.convertAndSendToUser(
            access.peerId().toString(),
            "/queue/conversations",
            reactionEvent
        );
        return view;
    }

    @Transactional
    public MessageView sendMessage(UUID actorId, UUID conversationId, String rawBody) {
        return sendMessage(actorId, conversationId, rawBody, null);
    }

    @Transactional
    public MessageView sendMessage(UUID actorId, UUID conversationId, String rawBody, UUID replyToMessageId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        enforceNotBlockedOrNobody(actorId, access.peerId());

        Conversation conversation = access.conversation();
        UUID peerId = access.peerId();
        boolean friends = relationshipAccessLookup.areFriends(actorId, peerId);
        PrivacySettings peerPrivacy = privacyRepository.findById(peerId).orElse(null);
        MessagePolicy peerPolicy = peerPrivacy != null
            ? peerPrivacy.getMessagePolicy()
            : MessagePolicy.FRIENDS_ONLY;

        if (friends) {
            if (conversation.getRequestStatus() != ConversationRequestStatus.ACCEPTED) {
                conversation.setRequestStatus(ConversationRequestStatus.ACCEPTED);
                conversation.setRequestedByUserId(null);
            }
        } else if (peerPolicy == MessagePolicy.FRIENDS_ONLY) {
            if (conversation.getRequestStatus() == ConversationRequestStatus.REJECTED) {
                throw new ForbiddenException("Your message request was declined");
            }
            if (conversation.getRequestStatus() == ConversationRequestStatus.ACCEPTED
                && conversation.getRequestedByUserId() == null) {
                conversation.setRequestStatus(ConversationRequestStatus.PENDING);
                conversation.setRequestedByUserId(actorId);
            }
            if (conversation.getRequestStatus() == ConversationRequestStatus.PENDING) {
                if (conversation.getRequestedByUserId() == null) {
                    conversation.setRequestedByUserId(actorId);
                }
                if (actorId.equals(conversation.getRequestedByUserId())) {
                    long sentCount = messageRepository.countByConversationIdAndSenderId(conversationId, actorId);
                    if (sentCount >= 1) {
                        throw new ForbiddenException(
                            "You can send only 1 message until they accept your message request"
                        );
                    }
                } else {
                    throw new ForbiddenException("Accept this message request before replying");
                }
            }
        }

        String trimmed = rawBody != null ? rawBody.trim() : "";
        if (trimmed.isEmpty()) {
            throw new BadRequestException("Message body cannot be empty");
        }
        if (trimmed.length() > MAX_MESSAGE_LENGTH) {
            throw new BadRequestException("Message cannot exceed 2000 characters");
        }

        ChatMessage repliedMessage = null;
        if (replyToMessageId != null) {
            repliedMessage = messageRepository.findById(replyToMessageId)
                .filter(m -> conversationId.equals(m.getConversationId()))
                .orElseThrow(() -> new BadRequestException("Referenced reply message not found in this conversation"));
        }

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversationId);
        message.setSenderId(actorId);
        message.setBody(trimmed);
        message.setStatus(MessageStatus.SENT);
        if (repliedMessage != null) {
            message.setReplyToMessageId(repliedMessage.getId());
        }
        ChatMessage saved = messageRepository.save(message);

        access.conversation().setLastMessageAt(saved.getCreatedAt());
        conversationRepository.save(access.conversation());

        MessageView view = toMessageView(saved, repliedMessage);
        eventPublisher.publishEvent(
            new DirectMessageSentEvent(conversationId, saved.getId(), actorId, access.peerId())
        );

        ChatStreamEvent streamEvent = new ChatStreamEvent(
            "MESSAGE",
            conversationId,
            actorId,
            view,
            null,
            saved.getCreatedAt()
        );
        broadcastConversationEvent(conversationId, access.peerId(), streamEvent);
        return view;
    }

    @Transactional
    public void markDelivered(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Instant now = Instant.now();
        int updated = messageRepository.markDeliveredForRecipient(conversationId, actorId, now);
        if (updated > 0) {
            broadcastConversationEvent(
                conversationId,
                access.peerId(),
                new ChatStreamEvent("DELIVERED", conversationId, actorId, null, null, now)
            );
        }
    }

    @Transactional
    public void markRead(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Instant now = Instant.now();
        int updated = messageRepository.markReadForRecipient(conversationId, actorId, now);
        memberRepository.findById(new ConversationMemberId(conversationId, actorId))
            .ifPresent(member -> {
                member.setLastReadAt(now);
                memberRepository.save(member);
            });
        if (updated > 0) {
            broadcastConversationEvent(
                conversationId,
                access.peerId(),
                new ChatStreamEvent("READ", conversationId, actorId, null, null, now)
            );
        }
    }

    @Transactional(readOnly = true)
    public void sendTyping(UUID actorId, UUID conversationId, boolean typing) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        ChatStreamEvent typingEvent = new ChatStreamEvent(
            "TYPING",
            conversationId,
            actorId,
            null,
            typing,
            Instant.now()
        );
        messagingTemplate.convertAndSend("/topic/conversations/" + conversationId, typingEvent);
        messagingTemplate.convertAndSendToUser(
            access.peerId().toString(),
            "/queue/conversations",
            typingEvent
        );
    }

    @Transactional(readOnly = true)
    public void sendCallSignal(UUID actorId, UUID conversationId, CallSignalRequest request) {
        if (request == null || request.signalType() == null || request.callId() == null || request.callId().isBlank()) {
            throw new BadRequestException("Valid call signal payload is required");
        }
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        if (!relationshipAccessLookup.areFriends(actorId, access.peerId())) {
            throw new ForbiddenException("Only friends in an active conversation can call each other");
        }

        if ((request.signalType() == CallSignalType.OFFER || request.signalType() == CallSignalType.ANSWER)
            && (request.sdp() == null || request.sdp().isBlank())) {
            throw new BadRequestException("Session description is required for this call signal");
        }
        if (request.signalType() == CallSignalType.ICE_CANDIDATE
            && (request.candidate() == null || request.candidate().isBlank())) {
            throw new BadRequestException("ICE candidate is required");
        }

        User actor = userRepository.findById(actorId).orElse(null);
        UserProfile actorProfile = profileRepository.findById(actorId).orElse(null);
        String actorName = actorProfile != null
            ? actorProfile.getDisplayName()
            : (actor != null ? actor.getFullName() : "Friend");
        String actorAvatar = actorProfile != null
            ? mediaStorageService.resolveMediaUrl(actorProfile.getAvatarKey())
            : null;
        CallMediaType mediaType = request.mediaType() != null ? request.mediaType() : CallMediaType.AUDIO;

        CallSignalEvent event = new CallSignalEvent(
            request.callId().trim(),
            conversationId,
            actorId,
            actorName,
            actorAvatar,
            request.signalType(),
            mediaType,
            request.sdp(),
            request.candidate(),
            Instant.now()
        );
        messagingTemplate.convertAndSendToUser(
            access.peerId().toString(),
            "/queue/calls",
            event
        );
    }

    private void broadcastConversationEvent(
        UUID conversationId,
        UUID peerId,
        ChatStreamEvent event
    ) {
        TransactionAfterCommit.run(() -> {
            messagingTemplate.convertAndSend("/topic/conversations/" + conversationId, event);
            messagingTemplate.convertAndSendToUser(
                peerId.toString(),
                "/queue/conversations",
                event
            );
        });
    }

    @Transactional
    public ConversationSummary acceptMessageRequest(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        if (actorId.equals(conversation.getRequestedByUserId())) {
            throw new ForbiddenException("Only the recipient can accept a message request");
        }
        if (conversation.getRequestStatus() == ConversationRequestStatus.REJECTED) {
            throw new BadRequestException("This message request was already declined");
        }
        if (conversation.getRequestStatus() != ConversationRequestStatus.ACCEPTED) {
            conversation.setRequestStatus(ConversationRequestStatus.ACCEPTED);
            conversation = conversationRepository.save(conversation);
            broadcastConversationEvent(
                conversationId,
                access.peerId(),
                new ChatStreamEvent("REQUEST_ACCEPTED", conversationId, actorId, null, null, Instant.now())
            );
        }
        User peer = findActiveUserOrThrow(access.peerId());
        UserProfile peerProfile = profileRepository.findById(access.peerId()).orElse(null);
        PrivacySettings peerPrivacy = privacyRepository.findById(access.peerId()).orElse(null);
        List<ChatMessage> latest = messageRepository.findLatestByConversationIds(List.of(conversationId));
        ChatMessage lastMsg = latest.isEmpty() ? null : latest.get(0);
        long unread = unreadMapForConversations(List.of(conversationId), actorId)
            .getOrDefault(conversationId, 0L);
        boolean friends = relationshipAccessLookup.areFriends(actorId, access.peerId());
        return toConversationSummary(conversation, peer, peerProfile, peerPrivacy, lastMsg, unread, friends);
    }

    @Transactional
    public void rejectMessageRequest(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        if (actorId.equals(conversation.getRequestedByUserId())) {
            throw new ForbiddenException("Only the recipient can reject a message request");
        }
        if (conversation.getRequestStatus() != ConversationRequestStatus.REJECTED) {
            conversation.setRequestStatus(ConversationRequestStatus.REJECTED);
            conversationRepository.save(conversation);
            broadcastConversationEvent(
                conversationId,
                access.peerId(),
                new ChatStreamEvent("REQUEST_REJECTED", conversationId, actorId, null, null, Instant.now())
            );
        }
    }

    private Conversation createDirectConversation(
        UUID actorId,
        UUID targetUserId,
        String pairKey,
        boolean pendingRequest
    ) {
        Conversation conversation = new Conversation();
        conversation.setType(ConversationType.DIRECT);
        conversation.setDirectPairKey(pairKey);
        conversation.setRequestStatus(
            pendingRequest ? ConversationRequestStatus.PENDING : ConversationRequestStatus.ACCEPTED
        );
        conversation.setRequestedByUserId(pendingRequest ? actorId : null);
        try {
            Conversation saved = conversationRepository.save(conversation);
            ConversationMember m1 = new ConversationMember();
            m1.setId(new ConversationMemberId(saved.getId(), actorId));
            ConversationMember m2 = new ConversationMember();
            m2.setId(new ConversationMemberId(saved.getId(), targetUserId));
            memberRepository.saveAll(List.of(m1, m2));
            return saved;
        } catch (DataIntegrityViolationException ex) {
            return conversationRepository.findByDirectPairKey(pairKey)
                .orElseThrow(() -> ex);
        }
    }

    private ConversationAccess verifyMembershipAndPeerAccess(UUID actorId, UUID conversationId) {
        Conversation conversation = conversationRepository.findById(conversationId)
            .orElseThrow(() -> new NotFoundException("Conversation not found"));

        List<ConversationMember> members = memberRepository.findByIdConversationId(conversationId);
        boolean isMember = members.stream().anyMatch(m -> m.getId().userId().equals(actorId));
        if (!isMember) {
            throw new ForbiddenException("You are not a member of this conversation");
        }

        Optional<UUID> peerOpt = members.stream()
            .map(m -> m.getId().userId())
            .filter(id -> !id.equals(actorId))
            .findFirst();
        if (peerOpt.isEmpty()) {
            throw new NotFoundException("Conversation peer not found");
        }
        UUID peerId = peerOpt.get();
        findActiveUserOrThrow(peerId);
        if (relationshipAccessLookup.isBlockedEitherWay(actorId, peerId)) {
            throw new ForbiddenException("Messaging is unavailable for this user");
        }
        return new ConversationAccess(conversation, peerId);
    }

    private void enforceCanMessage(UUID senderId, UUID recipientId) {
        enforceNotBlockedOrNobody(senderId, recipientId);
    }

    private void enforceNotBlockedOrNobody(UUID senderId, UUID recipientId) {
        if (relationshipAccessLookup.isBlockedEitherWay(senderId, recipientId)) {
            throw new ForbiddenException("Cannot message this user");
        }
        PrivacySettings privacy = privacyRepository.findById(recipientId).orElse(null);
        if (privacy != null && privacy.getMessagePolicy() == MessagePolicy.NOBODY) {
            throw new ForbiddenException("This user is not accepting messages");
        }
    }

    private User findActiveUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));
    }

    private Map<UUID, Long> unreadMapForConversations(List<UUID> convIds, UUID viewerId) {
        if (convIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, Long> counts = new HashMap<>();
        for (Object[] row : messageRepository.countUnreadByConversationIds(convIds, viewerId)) {
            counts.put((UUID) row[0], ((Number) row[1]).longValue());
        }
        return counts;
    }

    private ConversationSummary toConversationSummary(
        Conversation conversation,
        User peer,
        UserProfile profile,
        PrivacySettings peerPrivacy,
        ChatMessage lastMessage,
        long unreadCount,
        boolean areFriends
    ) {
        String displayName = profile != null ? profile.getDisplayName() : peer.getFullName();
        String avatarUrl = profile != null ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey()) : null;
        String gender = profile != null ? profile.getGender() : null;
        boolean showOnline = (peerPrivacy == null || peerPrivacy.isShowOnlineStatus())
            && presenceService.isOnline(peer.getId());
        String preview = lastMessage != null ? truncate(lastMessage.getBody(), 120) : null;
        Instant lastAt = lastMessage != null ? lastMessage.getCreatedAt() : conversation.getLastMessageAt();
        ConversationRequestStatus effectiveStatus = areFriends
            ? ConversationRequestStatus.ACCEPTED
            : conversation.getRequestStatus();
        UUID requesterId = areFriends ? null : conversation.getRequestedByUserId();

        return new ConversationSummary(
            conversation.getId(),
            new ChatPeerSummary(peer.getId(), displayName, avatarUrl, gender, showOnline),
            preview,
            lastAt,
            unreadCount,
            effectiveStatus,
            requesterId
        );
    }

    private Map<UUID, List<ReactionBadge>> loadReactionsByMessageIds(List<UUID> messageIds, UUID viewerId) {
        if (messageReactionRepository == null || messageIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, List<RawReaction>> grouped = new LinkedHashMap<>();
        for (ChatMessageReaction mr : messageReactionRepository.findByIdMessageIdIn(messageIds)) {
            grouped.computeIfAbsent(mr.getId().messageId(), k -> new ArrayList<>())
                .add(new RawReaction(mr.getEmoji(), mr.getId().userId()));
        }
        Map<UUID, List<ReactionBadge>> out = new LinkedHashMap<>();
        for (Map.Entry<UUID, List<RawReaction>> entry : grouped.entrySet()) {
            out.put(entry.getKey(), ReactionUtils.summarize(entry.getValue(), viewerId));
        }
        return out;
    }

    private MessageView toMessageView(ChatMessage message, ChatMessage repliedMessage) {
        return toMessageView(message, repliedMessage, List.of());
    }

    private MessageView toMessageView(
        ChatMessage message,
        ChatMessage repliedMessage,
        List<ReactionBadge> reactions
    ) {
        ReplyPreview replyPreview = repliedMessage != null
            ? new ReplyPreview(
                repliedMessage.getId(),
                repliedMessage.getSenderId(),
                truncate(repliedMessage.getBody(), 140)
            )
            : null;
        return new MessageView(
            message.getId(),
            message.getConversationId(),
            message.getSenderId(),
            message.getBody(),
            message.getStatus(),
            message.getDeliveredAt(),
            message.getReadAt(),
            message.getCreatedAt(),
            replyPreview,
            reactions
        );
    }

    private String truncate(String text, int maxLen) {
        if (text == null || text.length() <= maxLen) {
            return text;
        }
        return text.substring(0, maxLen - 1) + "…";
    }

    private record ConversationAccess(Conversation conversation, UUID peerId) {
    }
}
