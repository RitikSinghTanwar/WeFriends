package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.AddGroupMembersRequest;
import com.nearmefriends.api.chat.ChatDtos.AttachmentView;
import com.nearmefriends.api.chat.ChatDtos.CallMediaType;
import com.nearmefriends.api.chat.ChatDtos.CallSignalEvent;
import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.CallSignalType;
import com.nearmefriends.api.chat.ChatDtos.ChatPeerSummary;
import com.nearmefriends.api.chat.ChatDtos.ChatStreamEvent;
import com.nearmefriends.api.chat.ChatDtos.ConversationSummary;
import com.nearmefriends.api.chat.ChatDtos.CreateGroupConversationRequest;
import com.nearmefriends.api.chat.ChatDtos.CreatePollRequest;
import com.nearmefriends.api.chat.ChatDtos.GroupAvatarPresetRequest;
import com.nearmefriends.api.chat.ChatDtos.GroupMemberSummary;
import com.nearmefriends.api.chat.ChatDtos.LocationShareView;
import com.nearmefriends.api.chat.ChatDtos.MessagePageResponse;
import com.nearmefriends.api.chat.ChatDtos.MessageView;
import com.nearmefriends.api.chat.ChatDtos.PollOptionView;
import com.nearmefriends.api.chat.ChatDtos.PollView;
import com.nearmefriends.api.chat.ChatDtos.ReplyPreview;
import com.nearmefriends.api.chat.ChatDtos.SendDoodleRequest;
import com.nearmefriends.api.chat.ChatDtos.SendStickerRequest;
import com.nearmefriends.api.chat.ChatDtos.ShareLocationRequest;
import com.nearmefriends.api.chat.ChatDtos.StickerPayload;
import com.nearmefriends.api.chat.ChatDtos.UnreadCountResponse;
import com.nearmefriends.api.chat.ChatDtos.UpdateGroupMemberRoleRequest;
import com.nearmefriends.api.chat.ChatDtos.UpdateGroupSettingsRequest;
import com.nearmefriends.api.chat.ChatDtos.UpdateLocationRequest;
import com.nearmefriends.api.chat.ChatDtos.ViewOncePhotoResponse;
import com.nearmefriends.api.chat.ChatDtos.VotePollRequest;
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
import com.nearmefriends.api.storage.MediaStorageService.StoredAttachment;
import com.nearmefriends.api.storage.MediaStorageService.StoredMedia;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.io.IOException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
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
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("!dev-no-db")
public class ChatService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_MESSAGE_LENGTH = 2000;
    private static final int MAX_GROUP_MEMBERS = 30;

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
    private final ChatPollRepository pollRepository;
    private final ChatPollOptionRepository pollOptionRepository;
    private final ChatPollVoteRepository pollVoteRepository;
    private final MessageCryptoService messageCryptoService;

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
            null,
            null,
            null,
            null,
            null
        );
    }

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
        ChatMessageReactionRepository messageReactionRepository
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
            messageReactionRepository,
            null,
            null,
            null,
            null
        );
    }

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
        ChatMessageReactionRepository messageReactionRepository,
        ChatPollRepository pollRepository,
        ChatPollOptionRepository pollOptionRepository,
        ChatPollVoteRepository pollVoteRepository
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
            messageReactionRepository,
            pollRepository,
            pollOptionRepository,
            pollVoteRepository,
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
        @Autowired(required = false) ChatMessageReactionRepository messageReactionRepository,
        @Autowired(required = false) ChatPollRepository pollRepository,
        @Autowired(required = false) ChatPollOptionRepository pollOptionRepository,
        @Autowired(required = false) ChatPollVoteRepository pollVoteRepository,
        @Autowired(required = false) MessageCryptoService messageCryptoService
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
        this.pollRepository = pollRepository;
        this.pollOptionRepository = pollOptionRepository;
        this.pollVoteRepository = pollVoteRepository;
        this.messageCryptoService = messageCryptoService != null
            ? messageCryptoService
            : MessageCryptoService.createDefault();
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

    @Transactional
    public UUID unlockDirectChatFromSketchMatch(
        UUID playerAId,
        UUID playerBId,
        String doodlePayload,
        String prompt
    ) {
        if (playerAId == null || playerBId == null || playerAId.equals(playerBId)) {
            throw new BadRequestException("Invalid Mystery Sketch participants");
        }
        findActiveUserOrThrow(playerAId);
        findActiveUserOrThrow(playerBId);
        if (relationshipAccessLookup.isBlockedEitherWay(playerAId, playerBId)) {
            throw new ForbiddenException("Cannot unlock chat between blocked users");
        }

        String pairKey = Conversation.directPairKey(playerAId, playerBId);
        Conversation conversation = conversationRepository.findByDirectPairKey(pairKey)
            .orElseGet(() -> createDirectConversation(playerAId, playerBId, pairKey, false));

        if (conversation.getRequestStatus() != ConversationRequestStatus.ACCEPTED
            || conversation.getRequestedByUserId() != null) {
            conversation.setRequestStatus(ConversationRequestStatus.ACCEPTED);
            conversation.setRequestedByUserId(null);
            conversation = conversationRepository.save(conversation);
        }

        boolean hasStrokes = doodlePayload != null
            && doodlePayload.trim().startsWith("{")
            && doodlePayload.contains("\"points\"")
            && doodlePayload.length() <= 65536;

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversation.getId());
        message.setSenderId(playerAId);
        if (hasStrokes) {
            message.setMessageType(MessageType.DOODLE);
            message.setBody(encryptText(doodlePayload.trim()));
        } else {
            String safePrompt = prompt != null && !prompt.isBlank()
                ? prompt.trim()
                : "Mystery Sketch Match";
            message.setMessageType(MessageType.TEXT);
            message.setBody(encryptText("Mystery Sketch Match unlocked: " + safePrompt));
        }
        message.setStatus(MessageStatus.SENT);

        ChatMessage saved = messageRepository.save(message);
        conversation.setLastMessageAt(saved.getCreatedAt());
        conversationRepository.save(conversation);

        SenderInfo senderInfo = loadSenderInfoByIds(List.of(playerAId)).get(playerAId);
        MessageView view = toMessageView(saved, null, List.of(), senderInfo, null);
        broadcastConversationEvent(
            conversation.getId(),
            List.of(playerAId, playerBId),
            new ChatStreamEvent("MESSAGE", conversation.getId(), playerAId, view, null, saved.getCreatedAt())
        );

        return conversation.getId();
    }

    @Transactional
    public ConversationSummary createGroupConversation(UUID actorId, CreateGroupConversationRequest request) {
        User actor = findActiveUserOrThrow(actorId);
        String title = request.title() != null ? request.title().trim() : "";
        if (title.length() < 2) {
            throw new BadRequestException("Group name must be at least 2 characters");
        }
        List<UUID> invitedIds = request.memberIds() == null
            ? List.of()
            : request.memberIds().stream()
                .filter(id -> id != null && !id.equals(actorId))
                .distinct()
                .toList();
        if (invitedIds.isEmpty()) {
            throw new BadRequestException("Select at least one friend for the group");
        }
        if (invitedIds.size() + 1 > MAX_GROUP_MEMBERS) {
            throw new BadRequestException("Group cannot exceed " + MAX_GROUP_MEMBERS + " members");
        }

        Map<UUID, User> users = new HashMap<>();
        users.put(actorId, actor);
        for (UUID memberId : invitedIds) {
            User member = findActiveUserOrThrow(memberId);
            if (relationshipAccessLookup.isBlockedEitherWay(actorId, memberId)
                || !relationshipAccessLookup.areFriends(actorId, memberId)) {
                throw new BadRequestException("You can only add your friends to a group");
            }
            users.put(memberId, member);
        }

        Conversation conversation = new Conversation();
        conversation.setType(ConversationType.GROUP);
        conversation.setTitle(title);
        conversation.setCreatedByUserId(actorId);
        conversation.setManageMode(
            request.manageMode() != null ? request.manageMode() : GroupManageMode.ADMIN_ONLY
        );
        if (request.avatarPresetId() != null && !request.avatarPresetId().isBlank()) {
            conversation.setAvatarKey(normalizeToonPresetKey(request.avatarPresetId()));
        }
        conversation.setDirectPairKey("group:" + UUID.randomUUID());
        conversation.setRequestStatus(ConversationRequestStatus.ACCEPTED);
        Conversation saved = conversationRepository.save(conversation);

        List<ConversationMember> members = new ArrayList<>();
        ConversationMember ownerMember = new ConversationMember();
        ownerMember.setId(new ConversationMemberId(saved.getId(), actorId));
        ownerMember.setRole(GroupMemberRole.ADMIN);
        members.add(ownerMember);
        for (UUID memberId : invitedIds) {
            ConversationMember cm = new ConversationMember();
            cm.setId(new ConversationMemberId(saved.getId(), memberId));
            cm.setRole(GroupMemberRole.MEMBER);
            members.add(cm);
        }
        memberRepository.saveAll(members);

        broadcastConversationEvent(
            saved.getId(),
            invitedIds,
            new ChatStreamEvent("GROUP_UPDATED", saved.getId(), actorId, null, null, Instant.now())
        );

        List<UUID> allUserIds = new ArrayList<>(users.keySet());
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(allUserIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, PrivacySettings> privacies = privacyRepository.findAllById(allUserIds).stream()
            .collect(Collectors.toMap(PrivacySettings::getUserId, Function.identity()));
        return toGroupSummaryFromLookups(saved, members, actorId, users, profiles, privacies, null, 0L);
    }

    @Transactional
    public ConversationSummary updateGroupSettings(
        UUID actorId,
        UUID conversationId,
        UpdateGroupSettingsRequest request
    ) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        boolean isAdmin = isActorGroupAdmin(conversation, access.members(), actorId);

        if (request != null && request.manageMode() != null && request.manageMode() != conversation.getManageMode()) {
            if (!isAdmin) {
                throw new ForbiddenException("Only group admins can change group permission settings");
            }
            conversation.setManageMode(request.manageMode());
        }

        if (request != null && request.title() != null) {
            enforceCanManageGroup(conversation, isAdmin);
            String trimmedTitle = request.title().trim();
            if (trimmedTitle.length() < 2 || trimmedTitle.length() > 80) {
                throw new BadRequestException("Group name must be between 2 and 80 characters");
            }
            conversation.setTitle(trimmedTitle);
        }

        Conversation saved = conversationRepository.save(conversation);
        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
        );
        return buildGroupSummaryForMembers(saved, access.members(), actorId);
    }

    @Transactional
    public ConversationSummary updateGroupPhoto(UUID actorId, UUID conversationId, MultipartFile file) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        enforceCanManageGroup(conversation, isActorGroupAdmin(conversation, access.members(), actorId));

        String previousKey = conversation.getAvatarKey();
        String newKey = mediaStorageService.storeProfilePhoto(actorId, file);
        conversation.setAvatarKey(newKey);
        Conversation saved = conversationRepository.save(conversation);
        deleteObsoleteCustomMedia(previousKey);

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
        );
        return buildGroupSummaryForMembers(saved, access.members(), actorId);
    }

    @Transactional
    public ConversationSummary selectGroupAvatarPreset(
        UUID actorId,
        UUID conversationId,
        GroupAvatarPresetRequest request
    ) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        enforceCanManageGroup(conversation, isActorGroupAdmin(conversation, access.members(), actorId));

        String previousKey = conversation.getAvatarKey();
        String presetKey = normalizeToonPresetKey(request.presetId());
        conversation.setAvatarKey(presetKey);
        Conversation saved = conversationRepository.save(conversation);
        deleteObsoleteCustomMedia(previousKey);

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
        );
        return buildGroupSummaryForMembers(saved, access.members(), actorId);
    }

    @Transactional
    public ConversationSummary deleteGroupPhoto(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        enforceCanManageGroup(conversation, isActorGroupAdmin(conversation, access.members(), actorId));

        String previousKey = conversation.getAvatarKey();
        if (previousKey != null) {
            conversation.setAvatarKey(null);
            conversation = conversationRepository.save(conversation);
            deleteObsoleteCustomMedia(previousKey);
            broadcastConversationEvent(
                conversationId,
                access.otherMemberIds(),
                new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
            );
        }
        return buildGroupSummaryForMembers(conversation, access.members(), actorId);
    }

    @Transactional
    public ConversationSummary addGroupMembers(
        UUID actorId,
        UUID conversationId,
        AddGroupMembersRequest request
    ) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        enforceCanManageGroup(conversation, isActorGroupAdmin(conversation, access.members(), actorId));

        Set<UUID> existingIds = access.members().stream()
            .map(m -> m.getId().userId())
            .collect(Collectors.toSet());
        List<UUID> toAdd = request.memberIds() == null
            ? List.of()
            : request.memberIds().stream()
                .filter(id -> id != null && !existingIds.contains(id))
                .distinct()
                .toList();
        if (toAdd.isEmpty()) {
            throw new BadRequestException("Select at least one new friend to add");
        }
        if (existingIds.size() + toAdd.size() > MAX_GROUP_MEMBERS) {
            throw new BadRequestException("Group cannot exceed " + MAX_GROUP_MEMBERS + " members");
        }

        for (UUID memberId : toAdd) {
            findActiveUserOrThrow(memberId);
            if (relationshipAccessLookup.isBlockedEitherWay(actorId, memberId)
                || !relationshipAccessLookup.areFriends(actorId, memberId)) {
                throw new BadRequestException("You can only add your friends to a group");
            }
        }

        List<ConversationMember> newMembers = new ArrayList<>();
        for (UUID memberId : toAdd) {
            ConversationMember cm = new ConversationMember();
            cm.setId(new ConversationMemberId(conversationId, memberId));
            cm.setRole(GroupMemberRole.MEMBER);
            newMembers.add(cm);
        }
        memberRepository.saveAll(newMembers);

        List<ConversationMember> allMembers = new ArrayList<>(access.members());
        allMembers.addAll(newMembers);
        List<UUID> notifyIds = allMembers.stream()
            .map(m -> m.getId().userId())
            .filter(id -> !id.equals(actorId))
            .distinct()
            .toList();

        broadcastConversationEvent(
            conversationId,
            notifyIds,
            new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
        );
        return buildGroupSummaryForMembers(conversation, allMembers, actorId);
    }

    @Transactional
    public void removeGroupMember(UUID actorId, UUID conversationId, UUID targetUserId) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        ConversationMember targetMember = access.members().stream()
            .filter(m -> m.getId().userId().equals(targetUserId))
            .findFirst()
            .orElseThrow(() -> new NotFoundException("Member is not in this group"));

        boolean selfRemoval = actorId.equals(targetUserId);
        boolean isActorAdmin = isActorGroupAdmin(conversation, access.members(), actorId);
        if (!selfRemoval) {
            enforceCanManageGroup(conversation, isActorAdmin);
            boolean targetIsAdmin = effectiveRole(conversation, targetMember) == GroupMemberRole.ADMIN;
            if (!isActorAdmin && targetIsAdmin) {
                throw new ForbiddenException("Only group admins can remove another admin");
            }
        }

        memberRepository.delete(targetMember);

        List<ConversationMember> remaining = access.members().stream()
            .filter(m -> !m.getId().userId().equals(targetUserId))
            .toList();

        if (!remaining.isEmpty()) {
            boolean hasRemainingAdmin = remaining.stream()
                .anyMatch(m -> m.getRole() == GroupMemberRole.ADMIN);
            if (!hasRemainingAdmin) {
                ConversationMember successor = remaining.stream()
                    .min(Comparator.comparing(
                        ConversationMember::getJoinedAt,
                        Comparator.nullsLast(Comparator.naturalOrder())
                    ))
                    .orElse(remaining.get(0));
                successor.setRole(GroupMemberRole.ADMIN);
                memberRepository.save(successor);
                conversation.setCreatedByUserId(successor.getId().userId());
                conversationRepository.save(conversation);
            } else if (targetUserId.equals(conversation.getCreatedByUserId())) {
                UUID nextAdminId = remaining.stream()
                    .filter(m -> m.getRole() == GroupMemberRole.ADMIN)
                    .map(m -> m.getId().userId())
                    .findFirst()
                    .orElse(null);
                conversation.setCreatedByUserId(nextAdminId);
                conversationRepository.save(conversation);
            }
        }

        List<UUID> notifyIds = new ArrayList<>(
            remaining.stream().map(m -> m.getId().userId()).toList()
        );
        if (!selfRemoval) {
            notifyIds.add(targetUserId);
        }
        notifyIds = notifyIds.stream().filter(id -> !id.equals(actorId)).distinct().toList();

        broadcastConversationEvent(
            conversationId,
            notifyIds,
            new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
        );
    }

    @Transactional
    public ConversationSummary updateGroupMemberRole(
        UUID actorId,
        UUID conversationId,
        UUID targetUserId,
        UpdateGroupMemberRoleRequest request
    ) {
        ConversationAccess access = verifyGroupAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        if (!isActorGroupAdmin(conversation, access.members(), actorId)) {
            throw new ForbiddenException("Only group admins can change member roles");
        }
        ConversationMember targetMember = access.members().stream()
            .filter(m -> m.getId().userId().equals(targetUserId))
            .findFirst()
            .orElseThrow(() -> new NotFoundException("Member is not in this group"));

        GroupMemberRole newRole = request.role();
        if (newRole == GroupMemberRole.MEMBER) {
            long adminCount = access.members().stream()
                .filter(m -> effectiveRole(conversation, m) == GroupMemberRole.ADMIN)
                .count();
            if (effectiveRole(conversation, targetMember) == GroupMemberRole.ADMIN && adminCount <= 1) {
                throw new BadRequestException("Group must have at least one admin");
            }
        }
        targetMember.setRole(newRole);
        memberRepository.save(targetMember);

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("GROUP_UPDATED", conversationId, actorId, null, null, Instant.now())
        );
        return buildGroupSummaryForMembers(conversation, access.members(), actorId);
    }

    @Transactional(readOnly = true)
    public List<ConversationSummary> listConversations(UUID viewerId) {
        List<Conversation> conversations = conversationRepository.findAllForUserOrderByActivityDesc(viewerId);
        if (conversations.isEmpty()) {
            return List.of();
        }
        List<UUID> convIds = conversations.stream().map(Conversation::getId).toList();
        Map<UUID, List<ConversationMember>> membersByConv = new HashMap<>();
        for (ConversationMember member : memberRepository.findByIdConversationIdIn(convIds)) {
            membersByConv.computeIfAbsent(member.getId().conversationId(), k -> new ArrayList<>())
                .add(member);
        }

        List<UUID> allUserIds = conversations.stream()
            .flatMap(conv -> membersByConv.getOrDefault(conv.getId(), List.of()).stream()
                .map(m -> m.getId().userId())
                .filter(id -> conv.getType() == ConversationType.GROUP || !id.equals(viewerId)))
            .distinct()
            .toList();
        Map<UUID, User> users = allUserIds.isEmpty()
            ? Map.of()
            : userRepository.findAllById(allUserIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = allUserIds.isEmpty()
            ? Map.of()
            : profileRepository.findAllById(allUserIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, PrivacySettings> privacies = allUserIds.isEmpty()
            ? Map.of()
            : privacyRepository.findAllById(allUserIds).stream()
                .collect(Collectors.toMap(PrivacySettings::getUserId, Function.identity()));
        Map<UUID, ChatMessage> latestByConv = messageRepository.findLatestByConversationIds(convIds).stream()
            .collect(Collectors.toMap(ChatMessage::getConversationId, Function.identity(), (a, b) -> a));
        Map<UUID, Long> unreadByConv = unreadMapForConversations(convIds, viewerId);

        List<ConversationSummary> summaries = new ArrayList<>();
        for (Conversation conv : conversations) {
            List<ConversationMember> convMembers = membersByConv.getOrDefault(conv.getId(), List.of());
            if (conv.getType() == ConversationType.GROUP) {
                summaries.add(toGroupSummaryFromLookups(
                    conv,
                    convMembers,
                    viewerId,
                    users,
                    profiles,
                    privacies,
                    latestByConv.get(conv.getId()),
                    unreadByConv.getOrDefault(conv.getId(), 0L)
                ));
                continue;
            }

            List<UUID> otherIds = convMembers.stream()
                .map(m -> m.getId().userId())
                .filter(id -> !id.equals(viewerId))
                .toList();
            if (otherIds.isEmpty()) {
                continue;
            }
            UUID peerId = otherIds.get(0);
            User peer = users.get(peerId);
            if (peer == null || peer.getStatus() != UserStatus.ACTIVE
                || relationshipAccessLookup.isBlockedEitherWay(viewerId, peerId)) {
                continue;
            }
            boolean friends = relationshipAccessLookup.areFriends(viewerId, peerId);
            boolean visible = friends
                || conv.getRequestStatus() != ConversationRequestStatus.REJECTED
                || viewerId.equals(conv.getRequestedByUserId());
            if (!visible) {
                continue;
            }
            summaries.add(toConversationSummary(
                conv,
                peer,
                profiles.get(peerId),
                privacies.get(peerId),
                latestByConv.get(conv.getId()),
                unreadByConv.getOrDefault(conv.getId(), 0L),
                friends
            ));
        }
        return summaries;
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
        List<UUID> messageIds = content.stream().map(ChatMessage::getId).toList();
        Map<UUID, List<ReactionBadge>> reactionsByMessage = loadReactionsByMessageIds(messageIds, viewerId);
        Map<UUID, PollView> pollsByMessage = loadPollsByMessageIds(messageIds, viewerId);
        List<UUID> senderIds = content.stream().map(ChatMessage::getSenderId).distinct().toList();
        Map<UUID, SenderInfo> senderInfoById = loadSenderInfoByIds(senderIds);
        List<MessageView> items = content.stream()
            .map(msg -> {
                UUID replyId = msg.getReplyToMessageId();
                return toMessageView(
                    msg,
                    replyId != null ? replyById.get(replyId) : null,
                    reactionsByMessage.getOrDefault(msg.getId(), List.of()),
                    senderInfoById.get(msg.getSenderId()),
                    pollsByMessage.get(msg.getId())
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
        if (message.getDeletedAt() != null || message.getMessageType() == MessageType.DELETED) {
            throw new BadRequestException("Cannot react to a deleted message");
        }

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
        PollView pollView = loadPollsByMessageIds(List.of(messageId), actorId).get(messageId);
        SenderInfo senderInfo = loadSenderInfoByIds(List.of(message.getSenderId())).get(message.getSenderId());
        MessageView view = toMessageView(message, repliedMessage, updatedReactions, senderInfo, pollView);
        ChatStreamEvent reactionEvent = new ChatStreamEvent(
            "REACTION",
            conversationId,
            actorId,
            view,
            null,
            Instant.now()
        );
        messagingTemplate.convertAndSend("/topic/conversations/" + conversationId, reactionEvent);
        for (UUID memberId : access.otherMemberIds()) {
            messagingTemplate.convertAndSendToUser(
                memberId.toString(),
                "/queue/conversations",
                reactionEvent
            );
        }
        return view;
    }

    @Transactional
    public MessageView sendMessage(UUID actorId, UUID conversationId, String rawBody) {
        return sendMessage(actorId, conversationId, rawBody, null);
    }

    @Transactional
    public MessageView sendMessage(UUID actorId, UUID conversationId, String rawBody, UUID replyToMessageId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        boolean isGroup = conversation.getType() == ConversationType.GROUP;
        enforceCanSendInConversation(actorId, conversationId, access);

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
        message.setMessageType(MessageType.TEXT);
        message.setBody(encryptText(trimmed));
        message.setStatus(MessageStatus.SENT);
        if (repliedMessage != null) {
            message.setReplyToMessageId(repliedMessage.getId());
        }
        ChatMessage saved = messageRepository.save(message);

        conversation.setLastMessageAt(saved.getCreatedAt());
        conversationRepository.save(conversation);

        SenderInfo senderInfo = loadSenderInfoByIds(List.of(actorId)).get(actorId);
        MessageView view = toMessageView(saved, repliedMessage, List.of(), senderInfo, null);
        for (UUID memberId : access.otherMemberIds()) {
            if (!isGroup || !relationshipAccessLookup.isBlockedEitherWay(actorId, memberId)) {
                eventPublisher.publishEvent(
                    new DirectMessageSentEvent(conversationId, saved.getId(), actorId, memberId)
                );
            }
        }

        ChatStreamEvent streamEvent = new ChatStreamEvent(
            "MESSAGE",
            conversationId,
            actorId,
            view,
            null,
            saved.getCreatedAt()
        );
        broadcastConversationEvent(conversationId, access.otherMemberIds(), streamEvent);
        return view;
    }

    @Transactional
    public MessageView createPoll(UUID actorId, UUID conversationId, CreatePollRequest request) {
        if (pollRepository == null || pollOptionRepository == null || pollVoteRepository == null) {
            throw new IllegalStateException("Poll persistence is not configured");
        }
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        boolean isGroup = conversation.getType() == ConversationType.GROUP;
        enforceCanSendInConversation(actorId, conversationId, access);

        String question = request != null && request.question() != null ? request.question().trim() : "";
        if (question.isEmpty() || question.length() > 240) {
            throw new BadRequestException("Poll question must be between 1 and 240 characters");
        }
        List<String> cleanedOptions = request.options() == null
            ? List.of()
            : request.options().stream()
                .filter(opt -> opt != null && !opt.trim().isEmpty())
                .map(String::trim)
                .toList();
        if (cleanedOptions.size() < 2 || cleanedOptions.size() > 8) {
            throw new BadRequestException("Poll must have between 2 and 8 non-empty options");
        }
        for (String opt : cleanedOptions) {
            if (opt.length() > 120) {
                throw new BadRequestException("Each poll option must be 120 characters or fewer");
            }
        }

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversationId);
        message.setSenderId(actorId);
        message.setMessageType(MessageType.POLL);
        message.setBody(encryptText(question));
        message.setStatus(MessageStatus.SENT);
        ChatMessage savedMessage = messageRepository.save(message);

        conversation.setLastMessageAt(savedMessage.getCreatedAt());
        conversationRepository.save(conversation);

        ChatPoll poll = new ChatPoll();
        poll.setConversationId(conversationId);
        poll.setMessageId(savedMessage.getId());
        poll.setCreatedByUserId(actorId);
        poll.setQuestion(encryptText(question));
        poll.setAllowMultiple(request.allowMultiple());
        poll.setClosed(false);
        ChatPoll savedPoll = pollRepository.save(poll);

        List<ChatPollOption> optionEntities = new ArrayList<>();
        for (int i = 0; i < cleanedOptions.size(); i++) {
            ChatPollOption option = new ChatPollOption();
            option.setPollId(savedPoll.getId());
            option.setOptionText(encryptText(cleanedOptions.get(i)));
            option.setSortOrder(i);
            optionEntities.add(option);
        }
        List<ChatPollOption> savedOptions = pollOptionRepository.saveAll(optionEntities);

        PollView pollView = buildPollView(savedPoll, savedOptions, List.of(), actorId);
        SenderInfo senderInfo = loadSenderInfoByIds(List.of(actorId)).get(actorId);
        MessageView view = toMessageView(savedMessage, null, List.of(), senderInfo, pollView);

        for (UUID memberId : access.otherMemberIds()) {
            if (!isGroup || !relationshipAccessLookup.isBlockedEitherWay(actorId, memberId)) {
                eventPublisher.publishEvent(
                    new DirectMessageSentEvent(conversationId, savedMessage.getId(), actorId, memberId)
                );
            }
        }

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("MESSAGE", conversationId, actorId, view, null, savedMessage.getCreatedAt())
        );
        return view;
    }

    @Transactional
    public MessageView votePoll(UUID actorId, UUID conversationId, UUID pollId, VotePollRequest request) {
        if (pollRepository == null || pollOptionRepository == null || pollVoteRepository == null) {
            throw new IllegalStateException("Poll persistence is not configured");
        }
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        if (access.conversation().getRequestStatus() == ConversationRequestStatus.REJECTED) {
            throw new ForbiddenException("Cannot vote on polls in a declined conversation");
        }
        ChatPoll poll = pollRepository.findById(pollId)
            .filter(p -> conversationId.equals(p.getConversationId()))
            .orElseThrow(() -> new NotFoundException("Poll not found in this conversation"));
        if (poll.isClosed()) {
            throw new BadRequestException("This poll is closed");
        }

        List<ChatPollOption> options = pollOptionRepository.findByPollIdOrderBySortOrderAsc(pollId);
        UUID optionId = request.optionId();
        boolean validOption = options.stream().anyMatch(opt -> optionId.equals(opt.getId()));
        if (!validOption) {
            throw new BadRequestException("Invalid poll option");
        }

        List<ChatPollVote> allVotes = new ArrayList<>(pollVoteRepository.findByIdPollId(pollId));
        ChatPollVote existingSame = allVotes.stream()
            .filter(v -> actorId.equals(v.getId().userId()) && optionId.equals(v.getId().optionId()))
            .findFirst()
            .orElse(null);

        if (!poll.isAllowMultiple()) {
            List<ChatPollVote> actorVotes = allVotes.stream()
                .filter(v -> actorId.equals(v.getId().userId()))
                .toList();
            if (!actorVotes.isEmpty()) {
                pollVoteRepository.deleteAll(actorVotes);
                allVotes.removeAll(actorVotes);
            }
            if (existingSame == null) {
                ChatPollVote vote = new ChatPollVote();
                vote.setId(new ChatPollVoteId(pollId, optionId, actorId));
                ChatPollVote savedVote = pollVoteRepository.save(vote);
                allVotes.add(savedVote);
            }
        } else {
            if (existingSame != null) {
                pollVoteRepository.delete(existingSame);
                allVotes.remove(existingSame);
            } else {
                ChatPollVote vote = new ChatPollVote();
                vote.setId(new ChatPollVoteId(pollId, optionId, actorId));
                ChatPollVote savedVote = pollVoteRepository.save(vote);
                allVotes.add(savedVote);
            }
        }

        ChatMessage message = messageRepository.findById(poll.getMessageId())
            .orElseThrow(() -> new NotFoundException("Poll message not found"));
        List<ReactionBadge> reactions = loadReactionsByMessageIds(List.of(message.getId()), actorId)
            .getOrDefault(message.getId(), List.of());
        SenderInfo senderInfo = loadSenderInfoByIds(List.of(message.getSenderId())).get(message.getSenderId());
        PollView pollView = buildPollView(poll, options, allVotes, actorId);
        MessageView view = toMessageView(message, null, reactions, senderInfo, pollView);

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("POLL_UPDATED", conversationId, actorId, view, null, Instant.now())
        );
        return view;
    }

    @Transactional
    public MessageView sendSticker(UUID actorId, UUID conversationId, SendStickerRequest request) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        enforceCanSendInConversation(actorId, conversationId, access);

        if ("KLIPY".equals(request.provider())) {
            String url = request.stickerUrl() != null ? request.stickerUrl().trim() : "";
            if (!(url.startsWith("https://") || url.startsWith("http://"))) {
                throw new BadRequestException("Valid KLIPY sticker URL is required");
            }
        }

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversationId);
        message.setSenderId(actorId);
        message.setMessageType(MessageType.STICKER);
        message.setBody(encryptText("Sticker"));
        message.setStatus(MessageStatus.SENT);
        message.setStickerProvider(request.provider());
        message.setStickerId(request.stickerId().trim());
        message.setStickerUrl(request.stickerUrl() != null ? request.stickerUrl().trim() : null);
        message.setStickerAnimated(request.animated());

        return persistAndBroadcastMessage(actorId, access, message, null, null);
    }

    @Transactional
    public MessageView sendDoodle(UUID actorId, UUID conversationId, SendDoodleRequest request) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        enforceCanSendInConversation(actorId, conversationId, access);

        String payload = request != null && request.doodlePayload() != null
            ? request.doodlePayload().trim()
            : "";
        if (payload.isEmpty() || payload.length() > 65536 || !payload.startsWith("{")) {
            throw new BadRequestException("Invalid doodle drawing payload");
        }

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversationId);
        message.setSenderId(actorId);
        message.setMessageType(MessageType.DOODLE);
        message.setBody(encryptText(payload));
        message.setStatus(MessageStatus.SENT);

        return persistAndBroadcastMessage(actorId, access, message, null, null);
    }

    @Transactional
    public MessageView sendAttachment(
        UUID actorId,
        UUID conversationId,
        MultipartFile file,
        boolean imageOnly,
        boolean viewOnce,
        String rawCaption
    ) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        enforceCanSendInConversation(actorId, conversationId, access);

        StoredAttachment stored = mediaStorageService.storeChatAttachment(actorId, file, imageOnly);
        boolean isImage = stored.contentType() != null && stored.contentType().startsWith("image/");
        if (viewOnce && !isImage) {
            mediaStorageService.deleteMedia(stored.objectKey());
            throw new BadRequestException("View once is only supported for photos");
        }

        String caption = rawCaption != null ? rawCaption.trim() : "";
        if (caption.length() > MAX_MESSAGE_LENGTH) {
            caption = caption.substring(0, MAX_MESSAGE_LENGTH);
        }

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversationId);
        message.setSenderId(actorId);
        message.setMessageType(isImage ? MessageType.IMAGE : MessageType.DOCUMENT);
        String bodyPlain = !caption.isEmpty()
            ? caption
            : isImage
                ? (viewOnce ? "View-once photo" : "Photo")
                : stored.fileName();
        message.setBody(encryptText(bodyPlain));
        message.setStatus(MessageStatus.SENT);
        message.setMediaKey(stored.objectKey());
        message.setMediaName(stored.fileName());
        message.setMediaMimeType(stored.contentType());
        message.setMediaSizeBytes(stored.sizeBytes());
        message.setViewOnce(viewOnce);

        return persistAndBroadcastMessage(actorId, access, message, null, null);
    }

    @Transactional
    public ViewOncePhotoResponse openViewOncePhoto(UUID actorId, UUID conversationId, UUID messageId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        if (access.conversation().getRequestStatus() == ConversationRequestStatus.REJECTED) {
            throw new ForbiddenException("Cannot open media in a declined conversation");
        }
        ChatMessage message = messageRepository.findById(messageId)
            .filter(m -> conversationId.equals(m.getConversationId()))
            .orElseThrow(() -> new NotFoundException("Message not found in this conversation"));
        if (message.getDeletedAt() != null || message.getMessageType() == MessageType.DELETED) {
            throw new BadRequestException("Cannot react to a deleted message");
        }

        if (message.getDeletedAt() != null || message.getMessageType() == MessageType.DELETED) {
            throw new NotFoundException("This message was deleted");
        }
        if (message.getMessageType() != MessageType.IMAGE || !message.isViewOnce()) {
            throw new BadRequestException("This message is not a view-once photo");
        }
        if (actorId.equals(message.getSenderId())) {
            throw new ForbiddenException("You cannot open a view-once photo you sent");
        }
        if (message.getViewedAt() != null || message.getMediaKey() == null) {
            throw new ForbiddenException("This view-once photo has already been viewed");
        }

        String mediaKey = message.getMediaKey();
        StoredMedia storedMedia = mediaStorageService.loadMedia(mediaKey);
        byte[] bytes;
        try {
            bytes = storedMedia.resource().getInputStream().readAllBytes();
        } catch (IOException ex) {
            throw new IllegalStateException("Could not read view-once photo", ex);
        }

        String mime = message.getMediaMimeType() != null
            ? message.getMediaMimeType()
            : storedMedia.mediaType().toString();
        String dataUrl = "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(bytes);

        message.setViewedAt(Instant.now());
        message.setViewedByUserId(actorId);
        message.setMediaKey(null);
        ChatMessage saved = messageRepository.save(message);
        deleteObsoleteCustomMedia(mediaKey);

        SenderInfo senderInfo = loadSenderInfoByIds(List.of(saved.getSenderId())).get(saved.getSenderId());
        List<ReactionBadge> reactions = loadReactionsByMessageIds(List.of(messageId), actorId)
            .getOrDefault(messageId, List.of());
        MessageView view = toMessageView(saved, null, reactions, senderInfo, null);

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("MESSAGE_UPDATED", conversationId, actorId, view, null, Instant.now())
        );
        return new ViewOncePhotoResponse(view, dataUrl, mime);
    }

    @Transactional
    public MessageView shareLiveLocation(UUID actorId, UUID conversationId, ShareLocationRequest request) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        enforceCanSendInConversation(actorId, conversationId, access);

        Instant now = Instant.now();
        int minutes = Math.max(5, Math.min(request.durationMinutes(), 1440));
        String label = request.label() != null && !request.label().isBlank()
            ? request.label().trim()
            : "Live location";

        ChatMessage message = new ChatMessage();
        message.setConversationId(conversationId);
        message.setSenderId(actorId);
        message.setMessageType(MessageType.LOCATION);
        message.setBody(encryptText(label));
        message.setStatus(MessageStatus.SENT);
        message.setLocationLat(request.latitude());
        message.setLocationLng(request.longitude());
        message.setLocationLabel(encryptText(label));
        message.setLocationExpiresAt(now.plus(minutes, ChronoUnit.MINUTES));
        message.setLocationUpdatedAt(now);

        return persistAndBroadcastMessage(actorId, access, message, null, null);
    }

    @Transactional
    public MessageView updateLiveLocation(
        UUID actorId,
        UUID conversationId,
        UUID messageId,
        UpdateLocationRequest request
    ) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        ChatMessage message = messageRepository.findById(messageId)
            .filter(m -> conversationId.equals(m.getConversationId()))
            .orElseThrow(() -> new NotFoundException("Location message not found"));

        if (!actorId.equals(message.getSenderId())) {
            throw new ForbiddenException("Only the sender can update their shared live location");
        }
        if (message.getMessageType() != MessageType.LOCATION || message.getDeletedAt() != null) {
            throw new BadRequestException("Message is not an active live location");
        }

        Instant now = Instant.now();
        if (request != null && request.stopSharing()) {
            message.setLocationExpiresAt(now);
            message.setLocationUpdatedAt(now);
        } else {
            if (message.getLocationExpiresAt() == null || !message.getLocationExpiresAt().isAfter(now)) {
                throw new BadRequestException("Live location sharing has expired");
            }
            if (request == null || request.latitude() == null || request.longitude() == null) {
                throw new BadRequestException("Coordinates are required");
            }
            message.setLocationLat(request.latitude());
            message.setLocationLng(request.longitude());
            message.setLocationUpdatedAt(now);
        }

        ChatMessage saved = messageRepository.save(message);
        SenderInfo senderInfo = loadSenderInfoByIds(List.of(saved.getSenderId())).get(saved.getSenderId());
        List<ReactionBadge> reactions = loadReactionsByMessageIds(List.of(messageId), actorId)
            .getOrDefault(messageId, List.of());
        MessageView view = toMessageView(saved, null, reactions, senderInfo, null);

        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("MESSAGE_UPDATED", conversationId, actorId, view, null, now)
        );
        return view;
    }

    @Transactional
    public MessageView deleteMessage(UUID actorId, UUID conversationId, UUID messageId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        ChatMessage message = messageRepository.findById(messageId)
            .filter(m -> conversationId.equals(m.getConversationId()))
            .orElseThrow(() -> new NotFoundException("Message not found in this conversation"));
        if (message.getDeletedAt() != null || message.getMessageType() == MessageType.DELETED) {
            throw new BadRequestException("Cannot react to a deleted message");
        }

        if (conversation.getType() == ConversationType.GROUP) {
            if (conversation.getManageMode() == GroupManageMode.ADMIN_ONLY) {
                if (!isActorGroupAdmin(conversation, access.members(), actorId)) {
                    throw new ForbiddenException("Only group admins can delete messages in this group");
                }
            }
        } else if (!actorId.equals(message.getSenderId())) {
            throw new ForbiddenException("You can only delete your own messages");
        }

        if (message.getDeletedAt() != null || message.getMessageType() == MessageType.DELETED) {
            SenderInfo senderInfo = loadSenderInfoByIds(List.of(message.getSenderId())).get(message.getSenderId());
            return toMessageView(message, null, List.of(), senderInfo, null);
        }

        if (message.getMessageType() == MessageType.POLL && pollRepository != null) {
            pollRepository.deleteByMessageId(messageId);
        }
        String previousMediaKey = message.getMediaKey();
        message.setMediaKey(null);
        message.setMediaName(null);
        message.setMediaMimeType(null);
        message.setMediaSizeBytes(null);
        message.setViewOnce(false);
        message.setStickerProvider(null);
        message.setStickerId(null);
        message.setStickerUrl(null);
        message.setStickerAnimated(false);
        message.setLocationLat(null);
        message.setLocationLng(null);
        message.setLocationLabel(null);
        message.setLocationExpiresAt(null);
        message.setLocationUpdatedAt(null);
        message.setReplyToMessageId(null);
        message.setMessageType(MessageType.DELETED);
        message.setBody("This message was deleted");
        message.setDeletedAt(Instant.now());
        message.setDeletedByUserId(actorId);
        ChatMessage saved = messageRepository.save(message);
        deleteObsoleteCustomMedia(previousMediaKey);

        SenderInfo senderInfo = loadSenderInfoByIds(List.of(saved.getSenderId())).get(saved.getSenderId());
        MessageView view = toMessageView(saved, null, List.of(), senderInfo, null);
        broadcastConversationEvent(
            conversationId,
            access.otherMemberIds(),
            new ChatStreamEvent("MESSAGE_DELETED", conversationId, actorId, view, null, Instant.now())
        );
        return view;
    }

    private MessageView persistAndBroadcastMessage(
        UUID actorId,
        ConversationAccess access,
        ChatMessage message,
        ChatMessage repliedMessage,
        PollView pollView
    ) {
        ChatMessage saved = messageRepository.save(message);
        Conversation conversation = access.conversation();
        conversation.setLastMessageAt(saved.getCreatedAt());
        conversationRepository.save(conversation);

        boolean isGroup = conversation.getType() == ConversationType.GROUP;
        SenderInfo senderInfo = loadSenderInfoByIds(List.of(actorId)).get(actorId);
        MessageView view = toMessageView(saved, repliedMessage, List.of(), senderInfo, pollView);

        for (UUID memberId : access.otherMemberIds()) {
            if (!isGroup || !relationshipAccessLookup.isBlockedEitherWay(actorId, memberId)) {
                eventPublisher.publishEvent(
                    new DirectMessageSentEvent(conversation.getId(), saved.getId(), actorId, memberId)
                );
            }
        }
        broadcastConversationEvent(
            conversation.getId(),
            access.otherMemberIds(),
            new ChatStreamEvent("MESSAGE", conversation.getId(), actorId, view, null, saved.getCreatedAt())
        );
        return view;
    }

    private void enforceCanSendInConversation(
        UUID actorId,
        UUID conversationId,
        ConversationAccess access
    ) {
        Conversation conversation = access.conversation();
        if (conversation.getType() == ConversationType.GROUP) {
            return;
        }
        enforceNotBlockedOrNobody(actorId, access.peerId());
        UUID peerId = access.peerId();
        boolean friends = relationshipAccessLookup.areFriends(actorId, peerId);
        PrivacySettings peerPrivacy = privacyRepository.findById(peerId).orElse(null);
        MessagePolicy peerPolicy = peerPrivacy != null
            ? peerPrivacy.getMessagePolicy()
            : MessagePolicy.FRIENDS_ONLY;

        if (friends) {
            if (conversation.getRequestStatus() != ConversationRequestStatus.ACCEPTED
                || conversation.getRequestedByUserId() != null) {
                conversation.setRequestStatus(ConversationRequestStatus.ACCEPTED);
                conversation.setRequestedByUserId(null);
                conversationRepository.save(conversation);
            }
        } else if (peerPolicy == MessagePolicy.FRIENDS_ONLY) {
            if (conversation.getRequestStatus() == ConversationRequestStatus.REJECTED) {
                throw new ForbiddenException("Your message request was declined");
            }
            if (conversation.getRequestStatus() == ConversationRequestStatus.ACCEPTED
                && conversation.getRequestedByUserId() == null
                && conversation.getLastMessageAt() == null) {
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
    }

    @Transactional
    public void markDelivered(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Instant now = Instant.now();
        int updated = messageRepository.markDeliveredForRecipient(conversationId, actorId, now);
        if (updated > 0) {
            broadcastConversationEvent(
                conversationId,
                access.otherMemberIds(),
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
                access.otherMemberIds(),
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
        for (UUID memberId : access.otherMemberIds()) {
            messagingTemplate.convertAndSendToUser(
                memberId.toString(),
                "/queue/conversations",
                typingEvent
            );
        }
    }

    @Transactional(readOnly = true)
    public void sendCallSignal(UUID actorId, UUID conversationId, CallSignalRequest request) {
        if (request == null || request.signalType() == null || request.callId() == null || request.callId().isBlank()) {
            throw new BadRequestException("Valid call signal payload is required");
        }
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        if (access.conversation().getType() == ConversationType.GROUP || access.peerId() == null) {
            throw new ForbiddenException("Only direct 1-to-1 friend chats support calls");
        }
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
        List<UUID> recipientIds,
        ChatStreamEvent event
    ) {
        TransactionAfterCommit.run(() -> {
            messagingTemplate.convertAndSend("/topic/conversations/" + conversationId, event);
            for (UUID memberId : recipientIds) {
                messagingTemplate.convertAndSendToUser(
                    memberId.toString(),
                    "/queue/conversations",
                    event
                );
            }
        });
    }

    @Transactional
    public ConversationSummary acceptMessageRequest(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        Conversation conversation = access.conversation();
        if (conversation.getType() == ConversationType.GROUP || access.peerId() == null) {
            throw new BadRequestException("Group conversations do not use message requests");
        }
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
                access.otherMemberIds(),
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
        if (conversation.getType() == ConversationType.GROUP || access.peerId() == null) {
            throw new BadRequestException("Group conversations do not use message requests");
        }
        if (actorId.equals(conversation.getRequestedByUserId())) {
            throw new ForbiddenException("Only the recipient can reject a message request");
        }
        if (conversation.getRequestStatus() != ConversationRequestStatus.REJECTED) {
            conversation.setRequestStatus(ConversationRequestStatus.REJECTED);
            conversationRepository.save(conversation);
            broadcastConversationEvent(
                conversationId,
                access.otherMemberIds(),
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

    private ConversationAccess verifyGroupAccess(UUID actorId, UUID conversationId) {
        ConversationAccess access = verifyMembershipAndPeerAccess(actorId, conversationId);
        if (access.conversation().getType() != ConversationType.GROUP) {
            throw new BadRequestException("This action is only supported for group conversations");
        }
        return access;
    }

    private ConversationAccess verifyMembershipAndPeerAccess(UUID actorId, UUID conversationId) {
        Conversation conversation = conversationRepository.findById(conversationId)
            .orElseThrow(() -> new NotFoundException("Conversation not found"));

        List<ConversationMember> members = memberRepository.findByIdConversationId(conversationId);
        boolean isMember = members.stream().anyMatch(m -> m.getId().userId().equals(actorId));
        if (!isMember) {
            throw new ForbiddenException("You are not a member of this conversation");
        }

        List<UUID> otherMemberIds = members.stream()
            .map(m -> m.getId().userId())
            .filter(id -> !id.equals(actorId))
            .distinct()
            .toList();
        if (conversation.getType() == ConversationType.GROUP) {
            return new ConversationAccess(conversation, null, otherMemberIds, members);
        }

        if (otherMemberIds.isEmpty()) {
            throw new NotFoundException("Conversation peer not found");
        }
        UUID peerId = otherMemberIds.get(0);
        findActiveUserOrThrow(peerId);
        if (relationshipAccessLookup.isBlockedEitherWay(actorId, peerId)) {
            throw new ForbiddenException("Messaging is unavailable for this user");
        }
        return new ConversationAccess(conversation, peerId, List.of(peerId), members);
    }

    private boolean isActorGroupAdmin(
        Conversation conversation,
        List<ConversationMember> members,
        UUID actorId
    ) {
        return members.stream()
            .filter(m -> m.getId().userId().equals(actorId))
            .anyMatch(m -> effectiveRole(conversation, m) == GroupMemberRole.ADMIN);
    }

    private GroupMemberRole effectiveRole(Conversation conversation, ConversationMember member) {
        if (member.getRole() == GroupMemberRole.ADMIN) {
            return GroupMemberRole.ADMIN;
        }
        if (conversation.getCreatedByUserId() != null
            && conversation.getCreatedByUserId().equals(member.getId().userId())) {
            return GroupMemberRole.ADMIN;
        }
        return GroupMemberRole.MEMBER;
    }

    private void enforceCanManageGroup(Conversation conversation, boolean isAdmin) {
        if (conversation.getManageMode() == GroupManageMode.ADMIN_ONLY && !isAdmin) {
            throw new ForbiddenException("Only group admins can update this group");
        }
    }

    private String normalizeToonPresetKey(String presetId) {
        if (presetId == null || presetId.isBlank()) {
            throw new BadRequestException("Avatar preset is required");
        }
        return MediaStorageService.TOON_AVATAR_PREFIX + presetId.trim().toLowerCase(Locale.ROOT);
    }

    private void deleteObsoleteCustomMedia(String previousKey) {
        if (previousKey != null && !MediaStorageService.isToonAvatarKey(previousKey)) {
            mediaStorageService.deleteMedia(previousKey);
        }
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

    private ChatPeerSummary toPeerSummary(User user, UserProfile profile, PrivacySettings privacy) {
        String displayName = profile != null ? profile.getDisplayName() : user.getFullName();
        String avatarUrl = profile != null ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey()) : null;
        String gender = profile != null ? profile.getGender() : null;
        boolean showOnline = (privacy == null || privacy.isShowOnlineStatus())
            && presenceService.isOnline(user.getId());
        return new ChatPeerSummary(user.getId(), displayName, avatarUrl, gender, showOnline);
    }

    private ConversationSummary buildGroupSummaryForMembers(
        Conversation conversation,
        List<ConversationMember> members,
        UUID viewerId
    ) {
        List<ChatMessage> latest = messageRepository.findLatestByConversationIds(List.of(conversation.getId()));
        ChatMessage lastMessage = latest.isEmpty() ? null : latest.get(0);
        long unread = unreadMapForConversations(List.of(conversation.getId()), viewerId)
            .getOrDefault(conversation.getId(), 0L);
        return buildGroupSummaryForMembers(conversation, members, viewerId, lastMessage, unread);
    }

    private ConversationSummary buildGroupSummaryForMembers(
        Conversation conversation,
        List<ConversationMember> members,
        UUID viewerId,
        ChatMessage lastMessage,
        long unreadCount
    ) {
        List<UUID> allUserIds = members.stream().map(m -> m.getId().userId()).distinct().toList();
        Map<UUID, User> users = allUserIds.isEmpty()
            ? Map.of()
            : userRepository.findAllById(allUserIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = allUserIds.isEmpty()
            ? Map.of()
            : profileRepository.findAllById(allUserIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, PrivacySettings> privacies = allUserIds.isEmpty()
            ? Map.of()
            : privacyRepository.findAllById(allUserIds).stream()
                .collect(Collectors.toMap(PrivacySettings::getUserId, Function.identity()));
        return toGroupSummaryFromLookups(
            conversation,
            members,
            viewerId,
            users,
            profiles,
            privacies,
            lastMessage,
            unreadCount
        );
    }

    private ConversationSummary toGroupSummaryFromLookups(
        Conversation conversation,
        List<ConversationMember> convMembers,
        UUID viewerId,
        Map<UUID, User> users,
        Map<UUID, UserProfile> profiles,
        Map<UUID, PrivacySettings> privacies,
        ChatMessage lastMessage,
        long unreadCount
    ) {
        List<ChatPeerSummary> otherMembers = new ArrayList<>();
        List<GroupMemberSummary> allMembers = new ArrayList<>();
        GroupMemberRole viewerRole = GroupMemberRole.MEMBER;

        for (ConversationMember cm : convMembers) {
            UUID uid = cm.getId().userId();
            User user = users.get(uid);
            if (user == null || user.getStatus() != UserStatus.ACTIVE) {
                continue;
            }
            UserProfile profile = profiles.get(uid);
            PrivacySettings privacy = privacies.get(uid);
            ChatPeerSummary peer = toPeerSummary(user, profile, privacy);
            GroupMemberRole role = effectiveRole(conversation, cm);
            boolean isCreator = uid.equals(conversation.getCreatedByUserId());
            if (uid.equals(viewerId)) {
                viewerRole = role;
            } else {
                otherMembers.add(peer);
            }
            allMembers.add(new GroupMemberSummary(
                peer.userId(),
                peer.displayName(),
                peer.avatarUrl(),
                peer.gender(),
                peer.online(),
                role,
                isCreator
            ));
        }

        allMembers.sort(
            Comparator.comparing((GroupMemberSummary m) -> m.role() != GroupMemberRole.ADMIN)
                .thenComparing(m -> !m.userId().equals(viewerId))
                .thenComparing(GroupMemberSummary::displayName, String.CASE_INSENSITIVE_ORDER)
        );

        String groupTitle = conversation.getTitle() != null && !conversation.getTitle().isBlank()
            ? conversation.getTitle()
            : "Friends Group";
        String groupAvatarUrl = mediaStorageService.resolveMediaUrl(conversation.getAvatarKey());
        ChatPeerSummary lead = otherMembers.isEmpty() ? null : otherMembers.get(0);
        ChatPeerSummary displayPeer = new ChatPeerSummary(
            lead != null ? lead.userId() : viewerId,
            groupTitle,
            groupAvatarUrl,
            null,
            otherMembers.stream().anyMatch(ChatPeerSummary::online)
        );
        String preview = formatLastMessagePreview(lastMessage);
        Instant lastAt = lastMessage != null ? lastMessage.getCreatedAt() : conversation.getLastMessageAt();

        return new ConversationSummary(
            conversation.getId(),
            displayPeer,
            preview,
            lastAt,
            unreadCount,
            ConversationRequestStatus.ACCEPTED,
            null,
            ConversationType.GROUP,
            groupTitle,
            allMembers.size(),
            otherMembers,
            groupAvatarUrl,
            conversation.getManageMode(),
            viewerRole,
            allMembers
        );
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
        String preview = formatLastMessagePreview(lastMessage);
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

    private String formatLastMessagePreview(ChatMessage lastMessage) {
        if (lastMessage == null) {
            return null;
        }
        if (lastMessage.getDeletedAt() != null || lastMessage.getMessageType() == MessageType.DELETED) {
            return "Message deleted";
        }
        String raw = switch (lastMessage.getMessageType()) {
            case POLL -> "Poll: " + decryptText(lastMessage.getBody());
            case STICKER -> "Sticker";
            case IMAGE -> lastMessage.isViewOnce() ? "View-once photo" : "Photo";
            case DOCUMENT -> "Document: " + (lastMessage.getMediaName() != null ? lastMessage.getMediaName() : decryptText(lastMessage.getBody()));
            case LOCATION -> "Live location";
            case DOODLE -> "Sent a doodle";
            case DELETED -> "Message deleted";
            default -> decryptText(lastMessage.getBody());
        };
        return truncate(raw, 120);
    }

    private Map<UUID, SenderInfo> loadSenderInfoByIds(List<UUID> senderIds) {
        if (senderIds == null || senderIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, User> users = userRepository.findAllById(senderIds).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(senderIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, SenderInfo> map = new HashMap<>();
        for (UUID senderId : senderIds) {
            User u = users.get(senderId);
            UserProfile p = profiles.get(senderId);
            String name = p != null ? p.getDisplayName() : (u != null ? u.getFullName() : null);
            String avatar = p != null ? mediaStorageService.resolveMediaUrl(p.getAvatarKey()) : null;
            map.put(senderId, new SenderInfo(name, avatar));
        }
        return map;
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

    private Map<UUID, PollView> loadPollsByMessageIds(List<UUID> messageIds, UUID viewerId) {
        if (pollRepository == null || pollOptionRepository == null || pollVoteRepository == null
            || messageIds == null || messageIds.isEmpty()) {
            return Map.of();
        }
        List<ChatPoll> polls = pollRepository.findByMessageIdIn(messageIds);
        if (polls.isEmpty()) {
            return Map.of();
        }
        List<UUID> pollIds = polls.stream().map(ChatPoll::getId).toList();
        Map<UUID, List<ChatPollOption>> optionsByPollId = pollOptionRepository.findByPollIdInOrderBySortOrderAsc(pollIds)
            .stream()
            .collect(Collectors.groupingBy(ChatPollOption::getPollId));
        Map<UUID, List<ChatPollVote>> votesByPollId = pollVoteRepository.findByIdPollIdIn(pollIds)
            .stream()
            .collect(Collectors.groupingBy(v -> v.getId().pollId()));
        Map<UUID, PollView> out = new HashMap<>();
        for (ChatPoll poll : polls) {
            out.put(
                poll.getMessageId(),
                buildPollView(
                    poll,
                    optionsByPollId.getOrDefault(poll.getId(), List.of()),
                    votesByPollId.getOrDefault(poll.getId(), List.of()),
                    viewerId
                )
            );
        }
        return out;
    }

    private PollView buildPollView(
        ChatPoll poll,
        List<ChatPollOption> options,
        List<ChatPollVote> votes,
        UUID viewerId
    ) {
        Map<UUID, List<UUID>> voterIdsByOption = new LinkedHashMap<>();
        for (ChatPollVote vote : votes) {
            voterIdsByOption.computeIfAbsent(vote.getId().optionId(), k -> new ArrayList<>())
                .add(vote.getId().userId());
        }
        List<PollOptionView> optionViews = options.stream()
            .sorted(Comparator.comparingInt(ChatPollOption::getSortOrder))
            .map(opt -> {
                List<UUID> voterIds = List.copyOf(voterIdsByOption.getOrDefault(opt.getId(), List.of()));
                boolean votedByViewer = viewerId != null && voterIds.contains(viewerId);
                return new PollOptionView(
                    opt.getId(),
                    decryptText(opt.getOptionText()),
                    voterIds.size(),
                    votedByViewer,
                    voterIds
                );
            })
            .toList();
        long totalVotes = votes.size();
        return new PollView(
            poll.getId(),
            decryptText(poll.getQuestion()),
            poll.isAllowMultiple(),
            poll.isClosed(),
            totalVotes,
            poll.getCreatedByUserId(),
            optionViews
        );
    }

    private MessageView toMessageView(
        ChatMessage message,
        ChatMessage repliedMessage,
        List<ReactionBadge> reactions,
        SenderInfo senderInfo,
        PollView pollView
    ) {
        boolean isDeleted = message.getDeletedAt() != null || message.getMessageType() == MessageType.DELETED;
        if (isDeleted) {
            return new MessageView(
                message.getId(),
                message.getConversationId(),
                message.getSenderId(),
                "This message was deleted",
                message.getStatus(),
                message.getDeliveredAt(),
                message.getReadAt(),
                message.getCreatedAt(),
                null,
                List.of(),
                senderInfo != null ? senderInfo.displayName() : null,
                senderInfo != null ? senderInfo.avatarUrl() : null,
                MessageType.DELETED,
                null,
                null,
                null,
                null,
                true
            );
        }

        ReplyPreview replyPreview = repliedMessage != null
            ? new ReplyPreview(
                repliedMessage.getId(),
                repliedMessage.getSenderId(),
                repliedMessage.getMessageType() == MessageType.DOODLE
                    ? "Doodle sketch"
                    : truncate(decryptText(repliedMessage.getBody()), 140)
            )
            : null;

        StickerPayload sticker = message.getMessageType() == MessageType.STICKER && message.getStickerProvider() != null
            ? new StickerPayload(
                message.getStickerProvider(),
                message.getStickerId(),
                message.getStickerUrl(),
                message.isStickerAnimated()
            )
            : null;

        AttachmentView attachment = null;
        if (message.getMessageType() == MessageType.IMAGE || message.getMessageType() == MessageType.DOCUMENT) {
            String mediaUrl = message.isViewOnce()
                ? null
                : mediaStorageService.resolveMediaUrl(message.getMediaKey());
            attachment = new AttachmentView(
                mediaUrl,
                message.getMediaName(),
                message.getMediaMimeType(),
                message.getMediaSizeBytes(),
                message.isViewOnce(),
                message.getViewedAt(),
                message.getViewedByUserId()
            );
        }

        LocationShareView location = null;
        if (message.getMessageType() == MessageType.LOCATION
            && message.getLocationLat() != null
            && message.getLocationLng() != null) {
            boolean expired = message.getLocationExpiresAt() == null
                || !message.getLocationExpiresAt().isAfter(Instant.now());
            location = new LocationShareView(
                message.getLocationLat(),
                message.getLocationLng(),
                decryptText(message.getLocationLabel()),
                message.getLocationExpiresAt(),
                message.getLocationUpdatedAt(),
                expired
            );
        }

        return new MessageView(
            message.getId(),
            message.getConversationId(),
            message.getSenderId(),
            decryptText(message.getBody()),
            message.getStatus(),
            message.getDeliveredAt(),
            message.getReadAt(),
            message.getCreatedAt(),
            replyPreview,
            reactions,
            senderInfo != null ? senderInfo.displayName() : null,
            senderInfo != null ? senderInfo.avatarUrl() : null,
            message.getMessageType(),
            pollView,
            sticker,
            attachment,
            location,
            false
        );
    }

    private String encryptText(String plaintext) {
        return messageCryptoService.encrypt(plaintext);
    }

    private String decryptText(String stored) {
        return messageCryptoService.decryptIfNeeded(stored);
    }

    private String truncate(String text, int maxLen) {
        if (text == null || text.length() <= maxLen) {
            return text;
        }
        return text.substring(0, maxLen - 1) + "…";
    }

    private record SenderInfo(String displayName, String avatarUrl) {
    }

    private record ConversationAccess(
        Conversation conversation,
        UUID peerId,
        List<UUID> otherMemberIds,
        List<ConversationMember> members
    ) {
    }
}
