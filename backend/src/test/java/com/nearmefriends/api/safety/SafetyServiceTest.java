package com.nearmefriends.api.safety;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.SocialEvents.UserBlockedEvent;
import com.nearmefriends.api.friendship.FriendRequest;
import com.nearmefriends.api.friendship.FriendRequestRepository;
import com.nearmefriends.api.friendship.FriendRequestStatus;
import com.nearmefriends.api.friendship.Friendship;
import com.nearmefriends.api.friendship.FriendshipBlockListener;
import com.nearmefriends.api.friendship.FriendshipRepository;
import com.nearmefriends.api.friendship.JpaRelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.safety.SafetyDtos.CreateReportRequest;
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
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
class SafetyServiceTest {

    @Mock
    private UserBlockRepository blockRepository;
    @Mock
    private ReportRepository reportRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private FriendshipRepository friendshipRepository;
    @Mock
    private FriendRequestRepository friendRequestRepository;

    private SafetyService safetyService;

    @BeforeEach
    void setUp() {
        safetyService = new SafetyService(
            blockRepository,
            reportRepository,
            userRepository,
            profileRepository,
            mediaStorageService,
            eventPublisher
        );
    }

    @Test
    void blockUserRejectsSelfSavesBlockAndPublishesCleanupEvent() {
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();

        assertThrows(BadRequestException.class, () -> safetyService.blockUser(alice, alice));

        when(userRepository.findById(bob)).thenReturn(Optional.of(activeUser(bob, "Bob")));
        when(blockRepository.findById(new UserBlockId(alice, bob))).thenReturn(Optional.empty());
        when(blockRepository.save(any())).thenAnswer(inv -> {
            UserBlock b = inv.getArgument(0);
            b.setCreatedAt(Instant.now());
            return b;
        });
        when(profileRepository.findById(bob)).thenReturn(Optional.empty());

        var summary = safetyService.blockUser(alice, bob);
        assertEquals(bob, summary.userId());
        assertEquals("Bob", summary.displayName());
        verify(eventPublisher).publishEvent(new UserBlockedEvent(alice, bob));

        SafetyBlockLookup blockLookup = new SafetyBlockLookup(blockRepository);
        JpaRelationshipAccessLookup accessLookup = new JpaRelationshipAccessLookup(friendshipRepository, blockLookup);
        when(blockRepository.existsBlockBetween(alice, bob)).thenReturn(true);
        assertTrue(accessLookup.isBlockedEitherWay(alice, bob));
    }

    @Test
    void friendshipBlockListenerDeletesFriendshipAndCancelsPendingRequest() {
        UUID alice = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID bob = UUID.fromString("00000000-0000-0000-0000-000000000002");

        Friendship friendship = new Friendship();
        friendship.setUserLowId(alice);
        friendship.setUserHighId(bob);
        FriendRequest pending = new FriendRequest();
        pending.setSenderId(alice);
        pending.setReceiverId(bob);
        pending.setStatus(FriendRequestStatus.PENDING);

        when(friendshipRepository.findByUserLowIdAndUserHighId(alice, bob)).thenReturn(Optional.of(friendship));
        when(friendRequestRepository.findPendingBetween(alice, bob)).thenReturn(Optional.of(pending));

        FriendshipBlockListener listener = new FriendshipBlockListener(friendshipRepository, friendRequestRepository);
        listener.onUserBlocked(new UserBlockedEvent(alice, bob));

        verify(friendshipRepository).delete(friendship);
        assertEquals(FriendRequestStatus.CANCELLED, pending.getStatus());
        verify(friendRequestRepository).save(pending);
    }

    @Test
    void submitReportValidatesSelfAndSavesOpenReport() {
        UUID alice = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        assertThrows(
            BadRequestException.class,
            () -> safetyService.submitReport(alice, new CreateReportRequest(ReportTargetType.USER, alice, "SPAM", null))
        );

        when(reportRepository.save(any())).thenAnswer(inv -> {
            Report r = inv.getArgument(0);
            r.setId(UUID.randomUUID());
            return r;
        });

        var view = safetyService.submitReport(
            alice,
            new CreateReportRequest(ReportTargetType.POST, postId, "HARASSMENT", "Offensive post")
        );
        assertEquals(ReportStatus.OPEN, view.status());
        assertEquals(ReportTargetType.POST, view.targetType());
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
