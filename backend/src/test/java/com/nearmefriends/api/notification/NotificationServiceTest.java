package com.nearmefriends.api.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.SocialEvents.FriendRequestSentEvent;
import com.nearmefriends.api.notification.NotificationDtos.NotificationView;
import com.nearmefriends.api.notification.NotificationDtos.UpdateNotificationPreferencesRequest;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private NotificationPreferenceRepository preferenceRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private NotificationService notificationService;
    private NotificationEventListener eventListener;

    @BeforeEach
    void setUp() {
        notificationService = new NotificationService(
            notificationRepository,
            preferenceRepository,
            userRepository,
            profileRepository,
            mediaStorageService,
            relationshipAccessLookup,
            messagingTemplate
        );
        eventListener = new NotificationEventListener(notificationService);
    }

    @Test
    void respectsPreferencesBlocksAndDeliversRealTime() {
        UUID recipientId = UUID.randomUUID();
        UUID actorId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        when(userRepository.findById(recipientId)).thenReturn(Optional.of(activeUser(recipientId, "Aarav")));
        when(relationshipAccessLookup.isBlockedEitherWay(recipientId, actorId)).thenReturn(true);
        eventListener.onFriendRequestSent(new FriendRequestSentEvent(requestId, actorId, recipientId));
        verify(notificationRepository, never()).save(any());

        when(relationshipAccessLookup.isBlockedEitherWay(recipientId, actorId)).thenReturn(false);
        NotificationPreference mutedFriends = new NotificationPreference();
        mutedFriends.setUserId(recipientId);
        mutedFriends.setFriendRequests(false);
        when(preferenceRepository.findById(recipientId)).thenReturn(Optional.of(mutedFriends));
        eventListener.onFriendRequestSent(new FriendRequestSentEvent(requestId, actorId, recipientId));
        verify(notificationRepository, never()).save(any());

        mutedFriends.setFriendRequests(true);
        when(userRepository.findById(actorId)).thenReturn(Optional.of(activeUser(actorId, "Diya")));
        when(profileRepository.findById(actorId)).thenReturn(Optional.empty());
        when(notificationRepository.save(any())).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(UUID.randomUUID());
            n.setCreatedAt(Instant.now());
            return n;
        });

        eventListener.onFriendRequestSent(new FriendRequestSentEvent(requestId, actorId, recipientId));
        verify(notificationRepository).save(any());
        verify(messagingTemplate).convertAndSendToUser(
            eq(recipientId.toString()),
            eq("/queue/notifications"),
            any(NotificationView.class)
        );
    }

    @Test
    void markReadEnforcesRecipientOwnership() {
        UUID recipientId = UUID.randomUUID();
        UUID strangerId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();

        Notification n = new Notification();
        n.setId(notifId);
        n.setRecipientId(recipientId);
        n.setActorId(strangerId);
        n.setType(NotificationType.POST_LIKE);
        n.setTitle("New reaction");
        n.setCreatedAt(Instant.now());

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(n));
        assertThrows(ForbiddenException.class, () -> notificationService.markRead(strangerId, notifId));

        when(notificationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(strangerId)).thenReturn(Optional.of(activeUser(strangerId, "Diya")));
        when(profileRepository.findById(strangerId)).thenReturn(Optional.empty());

        NotificationView view = notificationService.markRead(recipientId, notifId);
        assertTrue(view.read());
    }

    @Test
    void updatesNotificationPreferences() {
        UUID userId = UUID.randomUUID();
        when(preferenceRepository.findById(userId)).thenReturn(Optional.empty());
        when(preferenceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var updated = notificationService.updatePreferences(
            userId,
            new UpdateNotificationPreferencesRequest(true, false, true, false)
        );
        assertTrue(updated.friendRequests());
        assertEquals(false, updated.messages());
        assertTrue(updated.postActivity());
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
