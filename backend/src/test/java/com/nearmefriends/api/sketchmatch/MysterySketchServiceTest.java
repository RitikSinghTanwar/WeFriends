package com.nearmefriends.api.sketchmatch;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.chat.ChatService;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.location.LocationDeadZoneRepository;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.notification.NotificationService;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.MysterySketchView;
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
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class MysterySketchServiceTest {

    @Mock
    private MysterySketchRepository sketchRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private PrivacySettingsRepository privacyRepository;
    @Mock
    private UserLocationRepository locationRepository;
    @Mock
    private LocationDeadZoneRepository deadZoneRepository;
    @Mock
    private InterestService interestService;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private ChatService chatService;
    @Mock
    private NotificationService notificationService;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private MysterySketchService sketchService;

    @BeforeEach
    void setUp() {
        sketchService = new MysterySketchService(
            sketchRepository,
            userRepository,
            profileRepository,
            privacyRepository,
            locationRepository,
            deadZoneRepository,
            interestService,
            relationshipAccessLookup,
            mediaStorageService,
            chatService,
            notificationService,
            messagingTemplate
        );
    }

    @Test
    void doesNotMatchExistingFriendsInQueue() {
        UUID hostId = UUID.randomUUID();
        UUID friendJoinerId = UUID.randomUUID();

        MysterySketchSession waitingHost = new MysterySketchSession();
        waitingHost.setId(UUID.randomUUID());
        waitingHost.setPlayerAId(hostId);
        waitingHost.setPrompt("Test prompt");
        waitingHost.setStatus(MysterySketchStatus.WAITING);
        waitingHost.setRadiusKm(0);
        waitingHost.setExpiresAt(Instant.now().plusSeconds(300));

        when(userRepository.findById(friendJoinerId)).thenReturn(Optional.of(activeUser(friendJoinerId, "Friend")));
        when(userRepository.findById(hostId)).thenReturn(Optional.of(activeUser(hostId, "Host")));
        when(sketchRepository.findActiveForUser(eq(friendJoinerId), any())).thenReturn(List.of());
        when(locationRepository.findActiveLocation(eq(friendJoinerId), any())).thenReturn(Optional.empty());
        when(sketchRepository.findOpenWaitingSessions(eq(friendJoinerId), any())).thenReturn(List.of(waitingHost));
        when(relationshipAccessLookup.isBlockedEitherWay(friendJoinerId, hostId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(friendJoinerId, hostId)).thenReturn(true);
        when(sketchRepository.saveAndFlush(any(MysterySketchSession.class))).thenAnswer(inv -> {
            MysterySketchSession s = inv.getArgument(0);
            if (s.getId() == null) s.setId(UUID.randomUUID());
            return s;
        });

        MysterySketchView view = sketchService.joinOrStartSession(friendJoinerId, 0);

        assertEquals(MysterySketchStatus.WAITING, view.status());
        assertNull(waitingHost.getPlayerBId());
    }

    @Test
    void mutualRevealUnlocksDirectChatAndExposesPartnerProfile() {
        UUID sessionId = UUID.randomUUID();
        UUID playerAId = UUID.randomUUID();
        UUID playerBId = UUID.randomUUID();
        UUID unlockedConversationId = UUID.randomUUID();

        MysterySketchSession session = new MysterySketchSession();
        session.setId(sessionId);
        session.setPlayerAId(playerAId);
        session.setPlayerBId(playerBId);
        session.setPrompt("Draw Sunday morning");
        session.setStatus(MysterySketchStatus.VOTING);
        session.setPlayerAReveal(true);
        session.setStrokesJson("{\"width\":360,\"height\":240,\"strokes\":[{\"color\":\"#7c5dfa\",\"size\":5,\"points\":[10,10,50,50]}]}");
        session.setExpiresAt(Instant.now().plusSeconds(300));

        when(sketchRepository.findById(sessionId)).thenReturn(Optional.of(session));
        when(chatService.unlockDirectChatFromSketchMatch(eq(playerAId), eq(playerBId), any(), any()))
            .thenReturn(unlockedConversationId);
        when(sketchRepository.save(any(MysterySketchSession.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(playerBId)).thenReturn(Optional.of(activeUser(playerBId, "Aarav")));
        when(interestService.getUserInterests(playerBId)).thenReturn(List.of());
        when(locationRepository.findActiveLocation(eq(playerAId), any())).thenReturn(Optional.empty());
        when(relationshipAccessLookup.areFriends(playerAId, playerBId)).thenReturn(false);

        // Partner (player B) votes reveal -> mutual match!
        when(userRepository.findById(playerAId)).thenReturn(Optional.of(activeUser(playerAId, "Diya")));
        when(interestService.getUserInterests(playerAId)).thenReturn(List.of());

        MysterySketchView result = sketchService.voteReveal(playerBId, sessionId, true);

        assertEquals(MysterySketchStatus.REVEALED, result.status());
        assertEquals(unlockedConversationId, result.conversationId());
        assertNotNull(result.partnerProfile());
        assertEquals("Diya", result.partnerProfile().displayName());
        assertEquals(false, result.partnerProfile().isFriend());
        verify(chatService).unlockDirectChatFromSketchMatch(eq(playerAId), eq(playerBId), any(), any());
    }

    @Test
    void passingKeepsPartnerIdentityHiddenAndDoesNotUnlockChat() {
        UUID sessionId = UUID.randomUUID();
        UUID playerAId = UUID.randomUUID();
        UUID playerBId = UUID.randomUUID();

        MysterySketchSession session = new MysterySketchSession();
        session.setId(sessionId);
        session.setPlayerAId(playerAId);
        session.setPlayerBId(playerBId);
        session.setPrompt("Draw a cozy spot");
        session.setStatus(MysterySketchStatus.VOTING);
        session.setExpiresAt(Instant.now().plusSeconds(300));

        when(sketchRepository.findById(sessionId)).thenReturn(Optional.of(session));
        when(sketchRepository.save(any(MysterySketchSession.class))).thenAnswer(inv -> inv.getArgument(0));

        MysterySketchView result = sketchService.voteReveal(playerAId, sessionId, false);

        assertEquals(MysterySketchStatus.PASSED, result.status());
        assertNull(result.conversationId());
        assertNull(result.partnerProfile());
        verify(chatService, never()).unlockDirectChatFromSketchMatch(any(), any(), any(), any());
    }

    private User activeUser(UUID id, String name) {
        User user = new User();
        user.setId(id);
        user.setEmail(name.toLowerCase() + "@example.com");
        user.setFullName(name);
        user.setUsername(name.toLowerCase());
        user.setPasswordHash("hash");
        user.setDateOfBirth(LocalDate.of(1999, 6, 15));
        user.setStatus(UserStatus.ACTIVE);
        return user;
    }
}
