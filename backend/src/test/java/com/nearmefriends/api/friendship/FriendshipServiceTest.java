package com.nearmefriends.api.friendship;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ConflictException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.FriendRequestAcceptedEvent;
import com.nearmefriends.api.common.SocialEvents.FriendRequestSentEvent;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipEventType;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipState;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipSyncEvent;
import com.nearmefriends.api.profile.FriendRequestPolicy;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceTest {

    @Mock
    private FriendRequestRepository friendRequestRepository;
    @Mock
    private FriendshipRepository friendshipRepository;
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
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private FriendshipService friendshipService;

    @BeforeEach
    void setUp() {
        friendshipService = new FriendshipService(
            friendRequestRepository,
            friendshipRepository,
            userRepository,
            profileRepository,
            privacyRepository,
            relationshipAccessLookup,
            mediaStorageService,
            eventPublisher,
            messagingTemplate
        );
    }

    @Test
    void sendRequestRejectsSelfBlockedExistingFriendAndDuplicate() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();

        assertThrows(BadRequestException.class, () -> friendshipService.sendRequest(alice, alice));

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(true);
        assertThrows(ForbiddenException.class, () -> friendshipService.sendRequest(alice, bob));

        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        assertThrows(ConflictException.class, () -> friendshipService.sendRequest(alice, bob));

        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.of(new FriendRequest()));
        assertThrows(ConflictException.class, () -> friendshipService.sendRequest(alice, bob));
    }

    @Test
    void sendRequestEnforcesFriendRequestPoliciesAndConcurrentInsertRace() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.empty());

        PrivacySettings nobody = new PrivacySettings();
        nobody.setUserId(bob);
        nobody.setFriendRequestPolicy(FriendRequestPolicy.NOBODY);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(nobody));
        assertThrows(ForbiddenException.class, () -> friendshipService.sendRequest(alice, bob));

        PrivacySettings fof = new PrivacySettings();
        fof.setUserId(bob);
        fof.setFriendRequestPolicy(FriendRequestPolicy.FRIENDS_OF_FRIENDS);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(fof));
        when(relationshipAccessLookup.countMutualFriends(alice, bob)).thenReturn(0);
        assertThrows(ForbiddenException.class, () -> friendshipService.sendRequest(alice, bob));

        when(relationshipAccessLookup.countMutualFriends(alice, bob)).thenReturn(1);
        when(friendRequestRepository.save(any())).thenThrow(new DataIntegrityViolationException("uq_friend_requests_pending_pair"));
        assertThrows(ConflictException.class, () -> friendshipService.sendRequest(alice, bob));
    }

    @Test
    void sendRequestSavesAndPublishesEvent() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.empty());
        when(privacyRepository.findById(bob)).thenReturn(Optional.empty());

        UserProfile profile = new UserProfile();
        profile.setUserId(bob);
        profile.setDisplayName("Bobby");
        profile.setCity("Bengaluru");
        when(profileRepository.findById(bob)).thenReturn(Optional.of(profile));

        when(friendRequestRepository.save(any())).thenAnswer(inv -> {
            FriendRequest r = inv.getArgument(0);
            r.setId(reqId);
            return r;
        });

        var view = friendshipService.sendRequest(alice, bob);
        assertEquals(reqId, view.requestId());
        assertEquals(bob, view.userId());
        assertEquals("Bobby", view.displayName());
        assertEquals(FriendRequestStatus.PENDING, view.status());

        ArgumentCaptor<FriendRequestSentEvent> eventCaptor = ArgumentCaptor.forClass(FriendRequestSentEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertEquals(reqId, eventCaptor.getValue().requestId());
        assertEquals(alice, eventCaptor.getValue().senderId());
        assertEquals(bob, eventCaptor.getValue().receiverId());
    }

    @Test
    void acceptRequestValidatesRecipientAndCreatesCanonicalFriendship() {
        UUID alice = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID bob = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID reqId = UUID.randomUUID();

        FriendRequest pending = new FriendRequest();
        pending.setId(reqId);
        pending.setSenderId(alice);
        pending.setReceiverId(bob);
        pending.setStatus(FriendRequestStatus.PENDING);

        when(friendRequestRepository.findById(reqId)).thenReturn(Optional.of(pending));
        assertThrows(ForbiddenException.class, () -> friendshipService.acceptRequest(alice, reqId));

        when(relationshipAccessLookup.isBlockedEitherWay(bob, alice)).thenReturn(false);
        when(userRepository.findById(alice)).thenReturn(Optional.of(activeUser(alice, "Alice")));
        when(friendRequestRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(friendshipRepository.existsByUserLowIdAndUserHighId(alice, bob)).thenReturn(false);
        when(profileRepository.findById(alice)).thenReturn(Optional.empty());

        var view = friendshipService.acceptRequest(bob, reqId);
        assertEquals(FriendRequestStatus.ACCEPTED, view.status());
        assertEquals(alice, view.userId());

        ArgumentCaptor<Friendship> friendshipCaptor = ArgumentCaptor.forClass(Friendship.class);
        verify(friendshipRepository).save(friendshipCaptor.capture());
        assertEquals(alice, friendshipCaptor.getValue().getUserLowId());
        assertEquals(bob, friendshipCaptor.getValue().getUserHighId());

        verify(eventPublisher).publishEvent(any(FriendRequestAcceptedEvent.class));
        verify(messagingTemplate).convertAndSendToUser(
            org.mockito.ArgumentMatchers.eq(alice.toString()),
            org.mockito.ArgumentMatchers.eq("/queue/relationships"),
            any(RelationshipSyncEvent.class)
        );
    }

    @Test
    void acceptRequestUsesUnsignedCanonicalOrderForHighBitUuids() {
        UUID lowUnsigned = UUID.fromString("0ac75fbf-215c-46ab-b6ec-9edf72c06222");
        UUID highUnsigned = UUID.fromString("bd7e04ec-c01c-4569-8158-7cdded88983a");
        UUID reqId = UUID.randomUUID();

        assertEquals(lowUnsigned, Friendship.low(highUnsigned, lowUnsigned));
        assertEquals(highUnsigned, Friendship.high(highUnsigned, lowUnsigned));

        FriendRequest pending = new FriendRequest();
        pending.setId(reqId);
        pending.setSenderId(lowUnsigned);
        pending.setReceiverId(highUnsigned);
        pending.setStatus(FriendRequestStatus.PENDING);

        when(friendRequestRepository.findById(reqId)).thenReturn(Optional.of(pending));
        when(relationshipAccessLookup.isBlockedEitherWay(highUnsigned, lowUnsigned)).thenReturn(false);
        when(userRepository.findById(lowUnsigned)).thenReturn(Optional.of(activeUser(lowUnsigned, "Diya")));
        when(friendRequestRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(friendshipRepository.existsByUserLowIdAndUserHighId(lowUnsigned, highUnsigned)).thenReturn(false);
        when(profileRepository.findById(lowUnsigned)).thenReturn(Optional.empty());

        var view = friendshipService.acceptRequest(highUnsigned, reqId);
        assertEquals(FriendRequestStatus.ACCEPTED, view.status());

        ArgumentCaptor<Friendship> friendshipCaptor = ArgumentCaptor.forClass(Friendship.class);
        verify(friendshipRepository).save(friendshipCaptor.capture());
        assertEquals(lowUnsigned, friendshipCaptor.getValue().getUserLowId());
        assertEquals(highUnsigned, friendshipCaptor.getValue().getUserHighId());
    }

    @Test
    void rejectAndCancelEnforceActorAndPendingState() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();

        FriendRequest req = new FriendRequest();
        req.setId(reqId);
        req.setSenderId(alice);
        req.setReceiverId(bob);
        req.setStatus(FriendRequestStatus.PENDING);

        when(friendRequestRepository.findById(reqId)).thenReturn(Optional.of(req));
        assertThrows(ForbiddenException.class, () -> friendshipService.rejectRequest(alice, reqId));
        assertThrows(ForbiddenException.class, () -> friendshipService.cancelRequest(bob, reqId));

        when(friendRequestRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(alice)).thenReturn(Optional.of(activeUser(alice, "Alice")));
        when(profileRepository.findById(alice)).thenReturn(Optional.empty());

        var rejected = friendshipService.rejectRequest(bob, reqId);
        assertEquals(FriendRequestStatus.REJECTED, rejected.status());
        verify(messagingTemplate).convertAndSendToUser(
            org.mockito.ArgumentMatchers.eq(alice.toString()),
            org.mockito.ArgumentMatchers.eq("/queue/relationships"),
            org.mockito.ArgumentMatchers.argThat((RelationshipSyncEvent e) ->
                e.eventType() == RelationshipEventType.REQUEST_REJECTED && reqId.equals(e.requestId()))
        );

        assertThrows(ConflictException.class, () -> friendshipService.cancelRequest(alice, reqId));

        UUID cancelReqId = UUID.randomUUID();
        FriendRequest pendingCancel = new FriendRequest();
        pendingCancel.setId(cancelReqId);
        pendingCancel.setSenderId(alice);
        pendingCancel.setReceiverId(bob);
        pendingCancel.setStatus(FriendRequestStatus.PENDING);
        when(friendRequestRepository.findById(cancelReqId)).thenReturn(Optional.of(pendingCancel));

        friendshipService.cancelRequest(alice, cancelReqId);
        assertEquals(FriendRequestStatus.CANCELLED, pendingCancel.getStatus());
        verify(messagingTemplate).convertAndSendToUser(
            org.mockito.ArgumentMatchers.eq(bob.toString()),
            org.mockito.ArgumentMatchers.eq("/queue/relationships"),
            org.mockito.ArgumentMatchers.argThat((RelationshipSyncEvent e) ->
                e.eventType() == RelationshipEventType.REQUEST_CANCELLED && cancelReqId.equals(e.requestId()))
        );
    }

    @Test
    void removeFriendDeletesExistingOrThrowsNotFound() {
        UUID alice = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID bob = UUID.fromString("00000000-0000-0000-0000-000000000002");

        when(friendshipRepository.findByUserLowIdAndUserHighId(alice, bob)).thenReturn(Optional.empty());
        assertThrows(NotFoundException.class, () -> friendshipService.removeFriend(alice, bob));

        Friendship friendship = new Friendship();
        friendship.setUserLowId(alice);
        friendship.setUserHighId(bob);
        when(friendshipRepository.findByUserLowIdAndUserHighId(alice, bob)).thenReturn(Optional.of(friendship));

        friendshipService.removeFriend(bob, alice);
        verify(friendshipRepository).delete(friendship);
        verify(messagingTemplate).convertAndSendToUser(
            org.mockito.ArgumentMatchers.eq(alice.toString()),
            org.mockito.ArgumentMatchers.eq("/queue/relationships"),
            org.mockito.ArgumentMatchers.argThat((RelationshipSyncEvent e) ->
                e.eventType() == RelationshipEventType.FRIEND_REMOVED)
        );
    }

    @Test
    void mutualFriendsRespectsPrivacyAndIntersectsFriends() {
        UUID alice = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID bob = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID charlie = UUID.fromString("00000000-0000-0000-0000-000000000003");
        UUID dave = UUID.fromString("00000000-0000-0000-0000-000000000004");

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);

        PrivacySettings privateSettings = new PrivacySettings();
        privateSettings.setUserId(bob);
        privateSettings.setProfileVisibility(ProfileVisibility.PRIVATE);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(privateSettings));
        assertThrows(ForbiddenException.class, () -> friendshipService.listMutualFriends(alice, bob));

        PrivacySettings publicSettings = new PrivacySettings();
        publicSettings.setUserId(bob);
        publicSettings.setProfileVisibility(ProfileVisibility.PUBLIC_NEARBY);
        when(privacyRepository.findById(bob)).thenReturn(Optional.of(publicSettings));

        Friendship aliceCharlie = friendship(alice, charlie);
        Friendship bobCharlie = friendship(bob, charlie);
        Friendship bobDave = friendship(bob, dave);
        when(friendshipRepository.findAllForUser(alice)).thenReturn(List.of(aliceCharlie));
        when(friendshipRepository.findAllForUser(bob)).thenReturn(List.of(bobCharlie, bobDave));
        when(userRepository.findAllById(List.of(charlie))).thenReturn(List.of(activeUser(charlie, "Charlie")));
        when(profileRepository.findAllById(List.of(charlie))).thenReturn(List.of());
        when(relationshipAccessLookup.isBlockedEitherWay(bob, charlie)).thenReturn(false);

        var mutuals = friendshipService.listMutualFriends(alice, bob);
        assertEquals(1, mutuals.size());
        assertEquals(charlie, mutuals.get(0).userId());
        assertEquals("Charlie", mutuals.get(0).displayName());
    }

    @Test
    void getRelationshipStatusReportsAllStates() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();

        var selfStatus = friendshipService.getRelationshipStatus(alice, alice);
        assertEquals(RelationshipState.SELF, selfStatus.status());
        assertNull(selfStatus.pendingRequestId());

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(relationshipAccessLookup.isBlockedEitherWay(alice, bob)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(true);
        assertEquals(RelationshipState.FRIENDS, friendshipService.getRelationshipStatus(alice, bob).status());

        when(relationshipAccessLookup.areFriends(alice, bob)).thenReturn(false);
        FriendRequest sent = new FriendRequest();
        sent.setId(reqId);
        sent.setSenderId(alice);
        sent.setReceiverId(bob);
        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.of(sent));
        var sentStatus = friendshipService.getRelationshipStatus(alice, bob);
        assertEquals(RelationshipState.REQUEST_SENT, sentStatus.status());
        assertEquals(reqId, sentStatus.pendingRequestId());

        FriendRequest received = new FriendRequest();
        received.setId(reqId);
        received.setSenderId(bob);
        received.setReceiverId(alice);
        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.of(received));
        var recvStatus = friendshipService.getRelationshipStatus(alice, bob);
        assertEquals(RelationshipState.REQUEST_RECEIVED, recvStatus.status());
        assertEquals(reqId, recvStatus.pendingRequestId());

        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.empty());
        assertEquals(RelationshipState.NONE, friendshipService.getRelationshipStatus(alice, bob).status());
    }

    private static User activeUser(UUID id, String fullName) {
        User user = new User();
        user.setId(id);
        user.setEmail(fullName.toLowerCase() + "@example.com");
        user.setFullName(fullName);
        user.setCity("Bengaluru");
        user.setPasswordHash("hashed");
        user.setDateOfBirth(LocalDate.now().minusYears(24));
        user.setStatus(UserStatus.ACTIVE);
        return user;
    }

    private static Friendship friendship(UUID a, UUID b) {
        Friendship f = new Friendship();
        f.setUserLowId(Friendship.low(a, b));
        f.setUserHighId(Friendship.high(a, b));
        return f;
    }
}
