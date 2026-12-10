package com.nearmefriends.api.chat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.chat.ChatDtos.CallMediaType;
import com.nearmefriends.api.chat.ChatDtos.CallSignalEvent;
import com.nearmefriends.api.chat.ChatDtos.CallSignalRequest;
import com.nearmefriends.api.chat.ChatDtos.CallSignalType;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.SocialEvents.DirectMessageSentEvent;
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
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class ChatServiceTest {

    @Mock
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationMemberRepository memberRepository;
    @Mock
    private ChatMessageRepository messageRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private PrivacySettingsRepository privacyRepository;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private WebSocketPresenceService presenceService;
    @Mock
    private SimpMessagingTemplate messagingTemplate;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private ChatService chatService;

    @BeforeEach
    void setUp() {
        chatService = new ChatService(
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
            eventPublisher
        );
    }

    @Test
    void startConversationEnforcesMessagePolicyAndBlocks() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();

        assertThrows(BadRequestException.class, () -> chatService.startOrGetDirectConversation(alice, alice));

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(true);
        assertThrows(ForbiddenException.class, () -> chatService.startOrGetDirectConversation(alice, bob));

        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        PrivacySettings nobody = new PrivacySettings();
        nobody.setUserId(bob);
        nobody.setMessagePolicy(MessagePolicy.NOBODY);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(nobody));
        assertThrows(ForbiddenException.class, () -> chatService.startOrGetDirectConversation(alice, bob));

        PrivacySettings friendsOnly = new PrivacySettings();
        friendsOnly.setUserId(bob);
        friendsOnly.setMessagePolicy(MessagePolicy.FRIENDS_ONLY);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(friendsOnly));
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        UUID convId = UUID.randomUUID();
        String pairKey = Conversation.directPairKey(alice, bob);
        Conversation pendingConv = new Conversation();
        pendingConv.setId(convId);
        pendingConv.setDirectPairKey(pairKey);
        pendingConv.setRequestStatus(ConversationRequestStatus.PENDING);
        pendingConv.setRequestedByUserId(alice);
        when(conversationRepository.findByDirectPairKey(pairKey)).thenReturn(Optional.of(pendingConv));
        when(profileRepository.findById(bob)).thenReturn(Optional.empty());
        when(messageRepository.findLatestByConversationIds(List.of(convId))).thenReturn(List.of());
        when(messageRepository.countUnreadByConversationIds(List.of(convId), alice)).thenReturn(List.of());
        when(presenceService.isOnline(bob)).thenReturn(true);

        var pendingSummary = chatService.startOrGetDirectConversation(alice, bob);
        assertEquals(ConversationRequestStatus.PENDING, pendingSummary.requestStatus());
        assertEquals(alice, pendingSummary.requestedByUserId());

        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        friendsOnly.setShowOnlineStatus(false);
        var summary = chatService.startOrGetDirectConversation(alice, bob);
        assertEquals(convId, summary.id());
        assertEquals(ConversationRequestStatus.ACCEPTED, summary.requestStatus());
        assertFalse(summary.peer().online());

        friendsOnly.setShowOnlineStatus(true);
        assertTrue(chatService.startOrGetDirectConversation(alice, bob).peer().online());
    }

    @Test
    void sendMessageChecksMembershipBroadcastsAndPublishesEvent() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID outsider = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        ConversationMember m1 = member(convId, alice);
        ConversationMember m2 = member(convId, bob);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(m1, m2));

        assertThrows(ForbiddenException.class, () -> chatService.sendMessage(outsider, convId, "Hi"));

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(privacyRepository.findById(bob)).thenReturn(Optional.empty());

        when(messageRepository.save(any())).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(msgId);
            m.setCreatedAt(Instant.now());
            return m;
        });

        var view = chatService.sendMessage(alice, convId, "  Hey Bob!  ");
        assertEquals("Hey Bob!", view.body());
        assertEquals(MessageStatus.SENT, view.status());

        verify(eventPublisher).publishEvent(new DirectMessageSentEvent(convId, msgId, alice, bob));
        verify(messagingTemplate).convertAndSend(eq("/topic/conversations/" + convId), any(Object.class));
        verify(messagingTemplate).convertAndSendToUser(eq(bob.toString()), eq("/queue/conversations"), any(Object.class));
    }

    @Test
    void markReadUpdatesMessagesAndBroadcastsReceipt() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        ConversationMember mAlice = member(convId, alice);
        ConversationMember mBob = member(convId, bob);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(mAlice, mBob));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(messageRepository.markReadForRecipient(eq(convId), eq(alice), any(Instant.class))).thenReturn(2);
        when(memberRepository.findById(new ConversationMemberId(convId, alice))).thenReturn(Optional.of(mAlice));

        chatService.markRead(alice, convId);
        verify(memberRepository).save(mAlice);
        verify(messagingTemplate).convertAndSend(eq("/topic/conversations/" + convId), any(Object.class));
    }

    @Test
    void sendMessageSupportsReplyToMessageWithinSameConversation() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID originalMsgId = UUID.randomUUID();
        UUID replyMsgId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        ConversationMember m1 = member(convId, alice);
        ConversationMember m2 = member(convId, bob);

        ChatMessage original = new ChatMessage();
        original.setId(originalMsgId);
        original.setConversationId(convId);
        original.setSenderId(bob);
        original.setBody("Are we meeting at 6?");

        ChatMessage otherConvMsg = new ChatMessage();
        otherConvMsg.setId(UUID.randomUUID());
        otherConvMsg.setConversationId(UUID.randomUUID());
        otherConvMsg.setSenderId(bob);
        otherConvMsg.setBody("Wrong conversation");

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(m1, m2));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(privacyRepository.findById(bob)).thenReturn(Optional.empty());
        when(messageRepository.findById(originalMsgId)).thenReturn(Optional.of(original));
        when(messageRepository.findById(otherConvMsg.getId())).thenReturn(Optional.of(otherConvMsg));
        when(messageRepository.save(any())).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(replyMsgId);
            m.setCreatedAt(Instant.now());
            return m;
        });

        assertThrows(
            BadRequestException.class,
            () -> chatService.sendMessage(alice, convId, "Reply", otherConvMsg.getId())
        );

        var view = chatService.sendMessage(alice, convId, "Yes, see you then!", originalMsgId);
        assertEquals(originalMsgId, view.replyTo().messageId());
        assertEquals(bob, view.replyTo().senderId());
        assertEquals("Are we meeting at 6?", view.replyTo().body());
    }

    @Test
    void sendCallSignalRequiresFriendshipAndConversationMembership() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        ConversationMember m1 = member(convId, alice);
        ConversationMember m2 = member(convId, bob);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(m1, m2));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);

        CallSignalRequest offer = new CallSignalRequest(
            "call-123",
            CallSignalType.OFFER,
            CallMediaType.VIDEO,
            "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n",
            null
        );

        assertThrows(ForbiddenException.class, () -> chatService.sendCallSignal(alice, convId, offer));

        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(userRepository.findById(alice)).thenReturn(Optional.of(activeUser(alice, "Alice")));
        when(profileRepository.findById(alice)).thenReturn(Optional.empty());

        chatService.sendCallSignal(alice, convId, offer);
        verify(messagingTemplate).convertAndSendToUser(
            eq(bob.toString()),
            eq("/queue/calls"),
            org.mockito.ArgumentMatchers.argThat((CallSignalEvent evt) ->
                "call-123".equals(evt.callId())
                    && evt.signalType() == CallSignalType.OFFER
                    && evt.mediaType() == CallMediaType.VIDEO
                    && evt.actorId().equals(alice)
            )
        );
    }

    @Test
    void getMessagesHandlesMessagesWithoutReplies() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        ConversationMember m1 = member(convId, alice);
        ConversationMember m2 = member(convId, bob);

        ChatMessage msg = new ChatMessage();
        msg.setId(UUID.randomUUID());
        msg.setConversationId(convId);
        msg.setSenderId(alice);
        msg.setBody("Hello without reply");
        msg.setStatus(MessageStatus.SENT);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(m1, m2));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(messageRepository.findByConversationIdOrderByCreatedAtDesc(convId, PageRequest.of(0, 30)))
            .thenReturn(new PageImpl<>(List.of(msg), PageRequest.of(0, 30), 1));

        var page = chatService.getMessages(alice, convId, 0, 30);
        assertEquals(1, page.items().size());
        assertEquals("Hello without reply", page.items().get(0).body());
        assertEquals(null, page.items().get(0).replyTo());
    }

    @Test
    void nonFriendPendingRequestAllowsOneMessageThenUnlocksAfterAccept() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setRequestStatus(ConversationRequestStatus.PENDING);
        conv.setRequestedByUserId(alice);
        ConversationMember m1 = member(convId, alice);
        ConversationMember m2 = member(convId, bob);

        PrivacySettings bobPrivacy = new PrivacySettings();
        bobPrivacy.setUserId(bob);
        bobPrivacy.setMessagePolicy(MessagePolicy.FRIENDS_ONLY);

        PrivacySettings alicePrivacy = new PrivacySettings();
        alicePrivacy.setUserId(alice);
        alicePrivacy.setMessagePolicy(MessagePolicy.FRIENDS_ONLY);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(m1, m2));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(userRepository.findById(alice)).thenReturn(Optional.of(activeUser(alice, "Alice")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.isBlockedEitherWay(bob, alice)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(bob, alice)).thenReturn(false);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(bobPrivacy));
        when(privacyRepository.findById(alice)).thenReturn(Optional.of(alicePrivacy));
        when(messageRepository.countByConversationIdAndSenderId(convId, alice)).thenReturn(0L, 1L);
        when(messageRepository.save(any())).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(UUID.randomUUID());
            m.setCreatedAt(Instant.now());
            return m;
        });
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // 1st intro message allowed
        var first = chatService.sendMessage(alice, convId, "Hi Bob, saw your profile!");
        assertEquals("Hi Bob, saw your profile!", first.body());

        // 2nd message blocked while still PENDING
        assertThrows(ForbiddenException.class, () -> chatService.sendMessage(alice, convId, "Second message"));

        // Sender cannot accept own request
        assertThrows(ForbiddenException.class, () -> chatService.acceptMessageRequest(alice, convId));

        // Recipient replying directly before Accept is blocked
        assertThrows(ForbiddenException.class, () -> chatService.sendMessage(bob, convId, "Reply before accept"));

        // Recipient accepts messaging (without creating friendship)
        when(profileRepository.findById(alice)).thenReturn(Optional.empty());
        when(messageRepository.findLatestByConversationIds(List.of(convId))).thenReturn(List.of());
        when(messageRepository.countUnreadByConversationIds(List.of(convId), bob)).thenReturn(List.of());
        var accepted = chatService.acceptMessageRequest(bob, convId);
        assertEquals(ConversationRequestStatus.ACCEPTED, accepted.requestStatus());

        // Now sender can send freely while still non-friends
        var second = chatService.sendMessage(alice, convId, "Thanks for accepting!");
        assertEquals("Thanks for accepting!", second.body());
    }

    @Test
    void rejectedMessageRequestBlocksSenderAndHidesFromRecipient() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setRequestStatus(ConversationRequestStatus.PENDING);
        conv.setRequestedByUserId(alice);
        ConversationMember m1 = member(convId, alice);
        ConversationMember m2 = member(convId, bob);

        PrivacySettings bobPrivacy = new PrivacySettings();
        bobPrivacy.setUserId(bob);
        bobPrivacy.setMessagePolicy(MessagePolicy.FRIENDS_ONLY);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(m1, m2));
        when(userRepository.findById(alice)).thenReturn(Optional.of(activeUser(alice, "Alice")));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(bob, alice)).thenReturn(false);
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(bob, alice)).thenReturn(false);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(bobPrivacy));

        chatService.rejectMessageRequest(bob, convId);
        assertEquals(ConversationRequestStatus.REJECTED, conv.getRequestStatus());

        assertThrows(ForbiddenException.class, () -> chatService.sendMessage(alice, convId, "Please?"));

        when(conversationRepository.findAllForUserOrderByActivityDesc(bob)).thenReturn(List.of(conv));
        when(memberRepository.findByIdConversationIdIn(List.of(convId))).thenReturn(List.of(m1, m2));
        when(userRepository.findAllById(List.of(alice))).thenReturn(List.of(activeUser(alice, "Alice")));
        assertTrue(chatService.listConversations(bob).isEmpty());
    }

    @Test
    void toggleMessageReactionSavesAndBroadcastsReactionEvent() {
        UUID actorId = UUID.randomUUID();
        UUID peerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();

        ChatMessageReactionRepository reactionRepo = org.mockito.Mockito.mock(ChatMessageReactionRepository.class);
        ChatService serviceWithReactions = new ChatService(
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
            reactionRepo
        );

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);

        ChatMessage message = new ChatMessage();
        message.setId(msgId);
        message.setConversationId(convId);
        message.setSenderId(peerId);
        message.setBody("Hello!");
        message.setStatus(MessageStatus.READ);
        message.setCreatedAt(Instant.now());

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(member(convId, actorId), member(convId, peerId)));
        when(userRepository.findById(peerId)).thenReturn(Optional.of(activeUser(peerId, "Peer")));
        when(relationshipAccessLookup.isBlockedEitherWay(actorId, peerId)).thenReturn(false);
        when(messageRepository.findById(msgId)).thenReturn(Optional.of(message));
        when(reactionRepo.findById(new ChatMessageReactionId(msgId, actorId))).thenReturn(Optional.empty());

        ChatMessageReaction saved = new ChatMessageReaction();
        saved.setId(new ChatMessageReactionId(msgId, actorId));
        saved.setEmoji("❤️");
        when(reactionRepo.findByIdMessageIdIn(List.of(msgId))).thenReturn(List.of(saved));

        var view = serviceWithReactions.toggleMessageReaction(actorId, convId, msgId, "❤️");
        assertEquals(1, view.reactions().size());
        assertEquals("❤️", view.reactions().get(0).emoji());
        assertTrue(view.reactions().get(0).reactedByViewer());
        verify(messagingTemplate).convertAndSend(eq("/topic/conversations/" + convId), any(com.nearmefriends.api.chat.ChatDtos.ChatStreamEvent.class));
    }

    @Test
    void createGroupConversationRequiresFriendsOnlyAndCreatesGroup() {
        UUID creator = UUID.randomUUID();
        UUID friend1 = UUID.randomUUID();
        UUID stranger = UUID.randomUUID();

        when(userRepository.findById(creator)).thenReturn(Optional.of(activeUser(creator, "Creator")));
        when(userRepository.findById(friend1)).thenReturn(Optional.of(activeUser(friend1, "Friend One")));
        when(userRepository.findById(stranger)).thenReturn(Optional.of(activeUser(stranger, "Stranger")));
        when(relationshipAccessLookup.isBlockedEitherWay(any(), any())).thenReturn(false);
        when(relationshipAccessLookup.areFriends(creator, friend1)).thenReturn(true);
        when(relationshipAccessLookup.areFriends(creator, stranger)).thenReturn(false);

        assertThrows(
            BadRequestException.class,
            () -> chatService.createGroupConversation(
                creator,
                new com.nearmefriends.api.chat.ChatDtos.CreateGroupConversationRequest(
                    "Weekend Crew",
                    List.of(friend1, stranger)
                )
            )
        );

        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> {
            Conversation c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            return c;
        });

        var created = chatService.createGroupConversation(
            creator,
            new com.nearmefriends.api.chat.ChatDtos.CreateGroupConversationRequest(
                "Weekend Crew",
                List.of(friend1)
            )
        );
        assertEquals(ConversationType.GROUP, created.type());
        assertEquals("Weekend Crew", created.title());
        assertEquals(2, created.memberCount());
        assertEquals(GroupManageMode.ADMIN_ONLY, created.manageMode());
        assertEquals(GroupMemberRole.ADMIN, created.viewerRole());
    }

    @Test
    void groupManageModeControlsRenameAndRemoveAndAutoPromotesLastAdmin() {
        UUID admin = UUID.randomUUID();
        UUID member1 = UUID.randomUUID();
        UUID member2 = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setType(ConversationType.GROUP);
        conv.setTitle("Old Name");
        conv.setCreatedByUserId(admin);
        conv.setManageMode(GroupManageMode.ADMIN_ONLY);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);

        ConversationMember cmAdmin = member(convId, admin);
        cmAdmin.setRole(GroupMemberRole.ADMIN);
        ConversationMember cm1 = member(convId, member1);
        cm1.setRole(GroupMemberRole.MEMBER);
        ConversationMember cm2 = member(convId, member2);
        cm2.setRole(GroupMemberRole.MEMBER);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(cmAdmin, cm1, cm2));

        // Member cannot rename or remove when mode is ADMIN_ONLY
        assertThrows(
            ForbiddenException.class,
            () -> chatService.updateGroupSettings(
                member1,
                convId,
                new com.nearmefriends.api.chat.ChatDtos.UpdateGroupSettingsRequest("Hijack", null)
            )
        );
        assertThrows(
            ForbiddenException.class,
            () -> chatService.removeGroupMember(member1, convId, member2)
        );

        // Admin switches mode to ANYONE and selects toon avatar
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findAllById(any())).thenReturn(List.of(
            activeUser(admin, "Admin"),
            activeUser(member1, "Member One"),
            activeUser(member2, "Member Two")
        ));
        var updated = chatService.updateGroupSettings(
            admin,
            convId,
            new com.nearmefriends.api.chat.ChatDtos.UpdateGroupSettingsRequest("Renamed Group", GroupManageMode.ANYONE)
        );
        assertEquals("Renamed Group", updated.title());
        assertEquals(GroupManageMode.ANYONE, updated.manageMode());

        when(mediaStorageService.resolveMediaUrl("toon:milo")).thenReturn("toon:milo");
        var withAvatar = chatService.selectGroupAvatarPreset(
            member1,
            convId,
            new com.nearmefriends.api.chat.ChatDtos.GroupAvatarPresetRequest("Milo")
        );
        assertEquals("toon:milo", withAvatar.avatarUrl());

        // In ANYONE mode, member1 can remove member2, and when admin leaves, member1 gets auto-promoted
        chatService.removeGroupMember(member1, convId, member2);
        verify(memberRepository).delete(cm2);

        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(cmAdmin, cm1));
        chatService.removeGroupMember(admin, convId, admin);
        verify(memberRepository).delete(cmAdmin);
        assertEquals(GroupMemberRole.ADMIN, cm1.getRole());
    }

    @Test
    void createPollAndVoteUpdatesOptionsAndBroadcasts() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        ChatPollRepository pollRepo = org.mockito.Mockito.mock(ChatPollRepository.class);
        ChatPollOptionRepository optionRepo = org.mockito.Mockito.mock(ChatPollOptionRepository.class);
        ChatPollVoteRepository voteRepo = org.mockito.Mockito.mock(ChatPollVoteRepository.class);

        ChatService pollService = new ChatService(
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
            pollRepo,
            optionRepo,
            voteRepo
        );

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setType(ConversationType.GROUP);
        conv.setTitle("Trip Plans");
        conv.setCreatedByUserId(alice);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(member(convId, alice), member(convId, bob)));
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findAllById(any())).thenReturn(List.of(activeUser(alice, "Alice")));

        UUID msgId = UUID.randomUUID();
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(msgId);
            m.setCreatedAt(Instant.now());
            return m;
        });

        UUID pollId = UUID.randomUUID();
        when(pollRepo.save(any(ChatPoll.class))).thenAnswer(inv -> {
            ChatPoll p = inv.getArgument(0);
            p.setId(pollId);
            return p;
        });

        UUID opt1Id = UUID.randomUUID();
        UUID opt2Id = UUID.randomUUID();
        when(optionRepo.saveAll(any())).thenAnswer(inv -> {
            List<ChatPollOption> list = inv.getArgument(0);
            list.get(0).setId(opt1Id);
            list.get(1).setId(opt2Id);
            return list;
        });

        var createdMsg = pollService.createPoll(
            alice,
            convId,
            new com.nearmefriends.api.chat.ChatDtos.CreatePollRequest(
                "Coffee or Dinner?",
                List.of("Coffee", "Dinner"),
                false
            )
        );
        assertEquals(MessageType.POLL, createdMsg.messageType());
        assertEquals("Coffee or Dinner?", createdMsg.poll().question());
        assertEquals(2, createdMsg.poll().options().size());
        assertEquals(0, createdMsg.poll().totalVotes());

        ChatPoll storedPoll = new ChatPoll();
        storedPoll.setId(pollId);
        storedPoll.setConversationId(convId);
        storedPoll.setMessageId(msgId);
        storedPoll.setQuestion("Coffee or Dinner?");
        storedPoll.setAllowMultiple(false);
        storedPoll.setClosed(false);

        ChatPollOption o1 = new ChatPollOption();
        o1.setId(opt1Id);
        o1.setPollId(pollId);
        o1.setOptionText("Coffee");
        o1.setSortOrder(0);
        ChatPollOption o2 = new ChatPollOption();
        o2.setId(opt2Id);
        o2.setPollId(pollId);
        o2.setOptionText("Dinner");
        o2.setSortOrder(1);

        ChatMessage storedMsg = new ChatMessage();
        storedMsg.setId(msgId);
        storedMsg.setConversationId(convId);
        storedMsg.setSenderId(alice);
        storedMsg.setMessageType(MessageType.POLL);
        storedMsg.setBody("Coffee or Dinner?");
        storedMsg.setCreatedAt(Instant.now());

        when(pollRepo.findById(pollId)).thenReturn(Optional.of(storedPoll));
        when(optionRepo.findByPollIdOrderBySortOrderAsc(pollId)).thenReturn(List.of(o1, o2));
        when(voteRepo.findByIdPollId(pollId)).thenReturn(List.of());
        when(voteRepo.save(any(ChatPollVote.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.findById(msgId)).thenReturn(Optional.of(storedMsg));

        var voted = pollService.votePoll(
            bob,
            convId,
            pollId,
            new com.nearmefriends.api.chat.ChatDtos.VotePollRequest(opt2Id)
        );
        assertEquals(1, voted.poll().totalVotes());
        assertEquals(0, voted.poll().options().get(0).voteCount());
        assertEquals(1, voted.poll().options().get(1).voteCount());
        assertTrue(voted.poll().options().get(1).votedByViewer());
        verify(messagingTemplate, org.mockito.Mockito.times(2)).convertAndSend(
            eq("/topic/conversations/" + convId),
            any(com.nearmefriends.api.chat.ChatDtos.ChatStreamEvent.class)
        );
    }

    @Test
    void deleteMessageRespectsGroupManageModeAndCleansUpMedia() {
        UUID admin = UUID.randomUUID();
        UUID member = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();

        Conversation groupConv = new Conversation();
        groupConv.setId(convId);
        groupConv.setType(ConversationType.GROUP);
        groupConv.setCreatedByUserId(admin);
        groupConv.setManageMode(GroupManageMode.ADMIN_ONLY);

        ConversationMember cmAdmin = member(convId, admin);
        cmAdmin.setRole(GroupMemberRole.ADMIN);
        ConversationMember cmMember = member(convId, member);
        cmMember.setRole(GroupMemberRole.MEMBER);

        ChatMessage docMsg = new ChatMessage();
        docMsg.setId(msgId);
        docMsg.setConversationId(convId);
        docMsg.setSenderId(member);
        docMsg.setMessageType(MessageType.DOCUMENT);
        docMsg.setBody("notes.pdf");
        docMsg.setMediaKey("chat-doc-123.pdf");
        docMsg.setCreatedAt(Instant.now());

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(groupConv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(cmAdmin, cmMember));
        when(messageRepository.findById(msgId)).thenReturn(Optional.of(docMsg));

        // Even the sender cannot delete in ADMIN_ONLY if they are not admin
        assertThrows(
            ForbiddenException.class,
            () -> chatService.deleteMessage(member, convId, msgId)
        );

        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findAllById(any())).thenReturn(List.of(activeUser(member, "Member")));

        var deletedByAdmin = chatService.deleteMessage(admin, convId, msgId);
        assertTrue(deletedByAdmin.deleted());
        assertEquals(MessageType.DELETED, deletedByAdmin.messageType());
        assertEquals("This message was deleted", deletedByAdmin.body());
        verify(mediaStorageService).deleteMedia("chat-doc-123.pdf");

        // In ANYONE mode, any member can delete
        groupConv.setManageMode(GroupManageMode.ANYONE);
        ChatMessage textMsg = new ChatMessage();
        UUID msg2Id = UUID.randomUUID();
        textMsg.setId(msg2Id);
        textMsg.setConversationId(convId);
        textMsg.setSenderId(admin);
        textMsg.setMessageType(MessageType.TEXT);
        textMsg.setBody("Hello");
        textMsg.setCreatedAt(Instant.now());
        when(messageRepository.findById(msg2Id)).thenReturn(Optional.of(textMsg));
        when(userRepository.findAllById(any())).thenReturn(List.of(activeUser(admin, "Admin")));

        var deletedByMember = chatService.deleteMessage(member, convId, msg2Id);
        assertTrue(deletedByMember.deleted());
    }

    @Test
    void viewOncePhotoHidesUrlBeforeOpenAndDeletesMediaAfterRecipientOpens() {
        UUID sender = UUID.randomUUID();
        UUID recipient = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setType(ConversationType.DIRECT);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);

        ChatMessage photoMsg = new ChatMessage();
        photoMsg.setId(msgId);
        photoMsg.setConversationId(convId);
        photoMsg.setSenderId(sender);
        photoMsg.setMessageType(MessageType.IMAGE);
        photoMsg.setBody("View-once photo");
        photoMsg.setMediaKey("chat-img-secret.jpg");
        photoMsg.setMediaName("secret.jpg");
        photoMsg.setMediaMimeType("image/jpeg");
        photoMsg.setMediaSizeBytes(1234L);
        photoMsg.setViewOnce(true);
        photoMsg.setCreatedAt(Instant.now());

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(member(convId, sender), member(convId, recipient)));
        when(userRepository.findById(sender)).thenReturn(Optional.of(activeUser(sender, "Sender")));
        when(userRepository.findById(recipient)).thenReturn(Optional.of(activeUser(recipient, "Recipient")));
        when(relationshipAccessLookup.isBlockedEitherWay(any(), any())).thenReturn(false);
        when(messageRepository.findById(msgId)).thenReturn(Optional.of(photoMsg));

        // Sender cannot open recipient's view-once photo
        assertThrows(ForbiddenException.class, () -> chatService.openViewOncePhoto(sender, convId, msgId));

        when(mediaStorageService.loadMedia("chat-img-secret.jpg")).thenReturn(
            new com.nearmefriends.api.storage.MediaStorageService.StoredMedia(
                new org.springframework.core.io.ByteArrayResource(new byte[]{1, 2, 3}),
                org.springframework.http.MediaType.IMAGE_JPEG
            )
        );
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findAllById(any())).thenReturn(List.of(activeUser(sender, "Sender")));

        var opened = chatService.openViewOncePhoto(recipient, convId, msgId);
        assertTrue(opened.dataUrl().startsWith("data:image/jpeg;base64,"));
        assertTrue(opened.message().attachment().viewOnce());
        assertEquals(null, opened.message().attachment().mediaUrl());
        assertEquals(recipient, opened.message().attachment().viewedByUserId());
        verify(mediaStorageService).deleteMedia("chat-img-secret.jpg");

        // Second open attempt fails
        assertThrows(ForbiddenException.class, () -> chatService.openViewOncePhoto(recipient, convId, msgId));
    }

    @Test
    void shareLiveLocationAndStopUpdatesExpiry() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID msgId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setType(ConversationType.DIRECT);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId)).thenReturn(List.of(member(convId, alice), member(convId, bob)));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(any(), any())).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findAllById(any())).thenReturn(List.of(activeUser(alice, "Alice")));
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            if (m.getId() == null) m.setId(msgId);
            if (m.getCreatedAt() == null) m.setCreatedAt(Instant.now());
            return m;
        });

        var shared = chatService.shareLiveLocation(
            alice,
            convId,
            new com.nearmefriends.api.chat.ChatDtos.ShareLocationRequest(12.9716, 77.5946, "MG Road", 60)
        );
        assertEquals(MessageType.LOCATION, shared.messageType());
        assertFalse(shared.location().expired());
        assertEquals(12.9716, shared.location().latitude());

        ChatMessage savedMsg = new ChatMessage();
        savedMsg.setId(msgId);
        savedMsg.setConversationId(convId);
        savedMsg.setSenderId(alice);
        savedMsg.setMessageType(MessageType.LOCATION);
        savedMsg.setLocationLat(12.9716);
        savedMsg.setLocationLng(77.5946);
        savedMsg.setLocationExpiresAt(Instant.now().plusSeconds(3600));
        savedMsg.setCreatedAt(Instant.now());
        when(messageRepository.findById(msgId)).thenReturn(Optional.of(savedMsg));

        var stopped = chatService.updateLiveLocation(
            alice,
            convId,
            msgId,
            new com.nearmefriends.api.chat.ChatDtos.UpdateLocationRequest(null, null, true)
        );
        assertTrue(stopped.location().expired());
    }

    @Test
    void acceptingFriendRequestUnlocksPendingOneMessageConversation() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setRequestStatus(ConversationRequestStatus.PENDING);
        conv.setRequestedByUserId(alice);

        PrivacySettings bobPrivacy = new PrivacySettings();
        bobPrivacy.setUserId(bob);
        bobPrivacy.setMessagePolicy(MessagePolicy.FRIENDS_ONLY);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId))
            .thenReturn(List.of(member(convId, alice), member(convId, bob)));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(bobPrivacy));
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.save(any())).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(UUID.randomUUID());
            m.setCreatedAt(Instant.now());
            return m;
        });

        var sent = chatService.sendMessage(alice, convId, "Now we are friends!");
        assertEquals("Now we are friends!", sent.body());
        assertEquals(ConversationRequestStatus.ACCEPTED, conv.getRequestStatus());
        assertEquals(null, conv.getRequestedByUserId());
    }

    @Test
    void alreadyActiveAcceptedConversationDoesNotRevertToPendingLimit() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);
        conv.setRequestedByUserId(null);
        conv.setLastMessageAt(Instant.now().minusSeconds(120));

        PrivacySettings bobPrivacy = new PrivacySettings();
        bobPrivacy.setUserId(bob);
        bobPrivacy.setMessagePolicy(MessagePolicy.FRIENDS_ONLY);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId))
            .thenReturn(List.of(member(convId, alice), member(convId, bob)));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(bobPrivacy));
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.save(any())).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(UUID.randomUUID());
            m.setCreatedAt(Instant.now());
            return m;
        });

        var sent = chatService.sendMessage(alice, convId, "Continuing our active chat!");
        assertEquals("Continuing our active chat!", sent.body());
        assertEquals(ConversationRequestStatus.ACCEPTED, conv.getRequestStatus());
    }

    @Test
    void sendsEncryptedDoodleAndDecryptsOnView() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID convId = UUID.randomUUID();

        Conversation conv = new Conversation();
        conv.setId(convId);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);

        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conv));
        when(memberRepository.findByIdConversationId(convId))
            .thenReturn(List.of(member(convId, alice), member(convId, bob)));
        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        when(messageRepository.save(any())).thenAnswer(inv -> {
            ChatMessage m = inv.getArgument(0);
            m.setId(UUID.randomUUID());
            m.setCreatedAt(Instant.now());
            return m;
        });

        String jsonPayload = "{\"width\":260,\"height\":180,\"strokes\":[{\"color\":\"#7c5dfa\",\"size\":4,\"points\":[10,20,40,50]}]}";
        var sent = chatService.sendDoodle(alice, convId, new com.nearmefriends.api.chat.ChatDtos.SendDoodleRequest(jsonPayload));
        assertEquals(MessageType.DOODLE, sent.messageType());
        assertEquals(jsonPayload, sent.body());
    }

    private static ConversationMember member(UUID convId, UUID userId) {
        ConversationMember m = new ConversationMember();
        m.setId(new ConversationMemberId(convId, userId));
        return m;
    }

    private static User activeUser(UUID id, String fullName) {
        User u = new User();
        u.setId(id);
        u.setEmail(fullName.toLowerCase() + "@example.com");
        u.setFullName(fullName);
        u.setPasswordHash("hashed");
        u.setDateOfBirth(LocalDate.now().minusYears(24));
        u.setStatus(UserStatus.ACTIVE);
        return u;
    }
}
