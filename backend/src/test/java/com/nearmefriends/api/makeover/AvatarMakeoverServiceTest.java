package com.nearmefriends.api.makeover;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.AvatarMakeoverView;
import com.nearmefriends.api.notification.NotificationService;
import com.nearmefriends.api.notification.NotificationType;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.sketchmatch.MysterySketchRepository;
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
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AvatarMakeoverServiceTest {

    @Mock
    private AvatarMakeoverRepository makeoverRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private NotificationService notificationService;
    @Mock
    private MysterySketchRepository mysterySketchRepository;

    private AvatarMakeoverService makeoverService;

    @BeforeEach
    void setUp() {
        makeoverService = new AvatarMakeoverService(
            makeoverRepository,
            userRepository,
            profileRepository,
            relationshipAccessLookup,
            mediaStorageService,
            notificationService,
            mysterySketchRepository
        );
    }

    @Test
    void rejectsNonFriendWithoutRevealedSketchMatch() {
        UUID artistId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(artistId)).thenReturn(Optional.of(activeUser(artistId, "Artist")));
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId, "Target")));
        when(relationshipAccessLookup.isBlockedEitherWay(artistId, targetId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(artistId, targetId)).thenReturn(false);
        when(mysterySketchRepository.existsRevealedBetween(artistId, targetId)).thenReturn(false);

        assertThrows(
            ForbiddenException.class,
            () -> makeoverService.sendMakeover(
                artistId,
                targetId,
                "{\"width\":240,\"height\":240,\"strokes\":[{\"color\":\"#7c5dfa\",\"size\":6,\"points\":[10,20,30,40]}]}"
            )
        );
    }

    @Test
    void sendsPendingMakeoverAndNotifiesTargetFriend() {
        UUID artistId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(artistId)).thenReturn(Optional.of(activeUser(artistId, "Anshu")));
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId, "Ritik")));
        when(relationshipAccessLookup.isBlockedEitherWay(artistId, targetId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(artistId, targetId)).thenReturn(true);
        when(makeoverRepository.findFirstByTargetUserIdAndArtistUserIdAndStatus(
            targetId,
            artistId,
            AvatarMakeoverStatus.PENDING
        )).thenReturn(Optional.empty());
        when(makeoverRepository.findByTargetUserIdAndStatusOrderByCreatedAtDesc(
            targetId,
            AvatarMakeoverStatus.PENDING
        )).thenReturn(List.of());
        when(makeoverRepository.save(any(AvatarMakeover.class))).thenAnswer(inv -> {
            AvatarMakeover entity = inv.getArgument(0);
            if (entity.getId() == null) entity.setId(UUID.randomUUID());
            return entity;
        });

        AvatarMakeoverView view = makeoverService.sendMakeover(
            artistId,
            targetId,
            "{\"width\":240,\"height\":240,\"strokes\":[{\"color\":\"#7c5dfa\",\"size\":6,\"points\":[10,20,30,40]}]}"
        );

        assertEquals(AvatarMakeoverStatus.PENDING, view.status());
        assertEquals(artistId, view.artistUserId());
        assertNotNull(view.id());
        verify(notificationService).createAndDeliver(
            eq(targetId),
            eq(artistId),
            eq(NotificationType.AVATAR_MAKEOVER),
            eq("AVATAR_MAKEOVER"),
            eq(view.id()),
            any(),
            any()
        );
    }

    @Test
    void activatesPendingMakeoverFor24HoursAndClearsPreviousActive() {
        UUID targetId = UUID.randomUUID();
        UUID oldId = UUID.randomUUID();
        UUID newId = UUID.randomUUID();

        AvatarMakeover oldActive = new AvatarMakeover();
        oldActive.setId(oldId);
        oldActive.setTargetUserId(targetId);
        oldActive.setArtistUserId(UUID.randomUUID());
        oldActive.setStatus(AvatarMakeoverStatus.ACTIVE);
        oldActive.setStrokesJson("{\"width\":240,\"height\":240,\"strokes\":[]}");

        AvatarMakeover pending = new AvatarMakeover();
        pending.setId(newId);
        pending.setTargetUserId(targetId);
        pending.setArtistUserId(UUID.randomUUID());
        pending.setStatus(AvatarMakeoverStatus.PENDING);
        pending.setStrokesJson("{\"width\":240,\"height\":240,\"strokes\":[]}");

        when(makeoverRepository.findById(newId)).thenReturn(Optional.of(pending));
        when(makeoverRepository.findCurrentActiveForUser(eq(targetId), any())).thenReturn(List.of(oldActive));
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId, "Ritik")));
        when(makeoverRepository.findByTargetUserIdAndStatusOrderByCreatedAtDesc(
            targetId,
            AvatarMakeoverStatus.PENDING
        )).thenReturn(List.of());

        makeoverService.activateMakeover(targetId, newId);

        assertEquals(AvatarMakeoverStatus.DISMISSED, oldActive.getStatus());
        assertEquals(AvatarMakeoverStatus.ACTIVE, pending.getStatus());
        assertNotNull(pending.getExpiresAt());
    }

    private User activeUser(UUID id, String name) {
        User user = new User();
        user.setId(id);
        user.setEmail(name.toLowerCase() + "@example.com");
        user.setFullName(name);
        user.setUsername(name.toLowerCase());
        user.setPasswordHash("hash");
        user.setDateOfBirth(LocalDate.of(1998, 5, 1));
        user.setStatus(UserStatus.ACTIVE);
        return user;
    }
}
