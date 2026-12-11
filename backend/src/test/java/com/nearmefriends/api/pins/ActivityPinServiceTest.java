package com.nearmefriends.api.pins;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.chat.Conversation;
import com.nearmefriends.api.chat.ConversationMember;
import com.nearmefriends.api.chat.ConversationMemberId;
import com.nearmefriends.api.chat.ConversationMemberRepository;
import com.nearmefriends.api.chat.ConversationRepository;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.location.LocationDeadZoneRepository;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.pins.ActivityPinDtos.CreateActivityPinRequest;
import com.nearmefriends.api.pins.ActivityPinDtos.UpdateActivityPinRequest;
import com.nearmefriends.api.pins.ActivityPinRepository.RawActivityPin;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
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

@ExtendWith(MockitoExtension.class)
class ActivityPinServiceTest {

    @Mock
    private ActivityPinRepository pinRepository;
    @Mock
    private UserLocationRepository locationRepository;
    @Mock
    private LocationDeadZoneRepository deadZoneRepository;
    @Mock
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationMemberRepository memberRepository;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private UserRepository userRepository;

    private ActivityPinService pinService;

    @BeforeEach
    void setUp() {
        pinService = new ActivityPinService(
            pinRepository,
            locationRepository,
            deadZoneRepository,
            conversationRepository,
            memberRepository,
            relationshipAccessLookup,
            mediaStorageService,
            userRepository
        );
    }

    @Test
    void blocksDroppingActivityPinInsideDeadZone() {
        UUID userId = UUID.randomUUID();
        when(deadZoneRepository.findMatchingEnabledZoneLabel(userId, 17.4326, 78.4071))
            .thenReturn(Optional.of("Home"));

        assertThrows(
            ForbiddenException.class,
            () -> pinService.createPin(
                userId,
                new CreateActivityPinRequest("Chai at Jubilee Hills", "CHAI_COFFEE", 17.4326, 78.4071, "Jubilee Hills", 180, 5)
            )
        );
    }

    @Test
    void createsExpiringPinAndAllowsOneTapJoinIntoMiniThread() {
        UUID creatorId = UUID.randomUUID();
        UUID joinerId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        UUID pinId = UUID.randomUUID();

        User creator = new User();
        creator.setId(creatorId);
        creator.setEmail("creator@example.com");
        creator.setFullName("Aarav");
        creator.setPasswordHash("pw");
        creator.setDateOfBirth(LocalDate.now().minusYears(25));
        creator.setStatus(UserStatus.ACTIVE);

        when(deadZoneRepository.findMatchingEnabledZoneLabel(any(), anyDouble(), anyDouble()))
            .thenReturn(Optional.empty());
        when(pinRepository.countActiveByCreator(eq(creatorId), any())).thenReturn(0L);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(conversationRepository.saveAndFlush(any(Conversation.class))).thenAnswer(inv -> {
            Conversation c = inv.getArgument(0);
            c.setId(convId);
            return c;
        });
        when(pinRepository.insertPin(any(), eq(convId), any(), any(), anyDouble(), anyDouble(), any(), anyInt(), any()))
            .thenReturn(pinId);

        Instant now = Instant.now();
        RawActivityPin createdRaw = new RawActivityPin(
            pinId, creatorId, "Aarav", null, "male", convId,
            "Need 1 player for badminton at 6 PM", "SPORTS",
            17.4326, 78.4071, "Jubilee Hills", 0.0, 1, 4, true,
            now.plusSeconds(10800), now
        );
        when(pinRepository.findActiveById(eq(pinId), eq(creatorId), anyDouble(), anyDouble(), any()))
            .thenReturn(Optional.of(createdRaw));

        var created = pinService.createPin(
            creatorId,
            new CreateActivityPinRequest("Need 1 player for badminton at 6 PM", "SPORTS", 17.4326, 78.4071, "Jubilee Hills", 180, 4)
        );
        assertEquals(convId, created.conversationId());
        assertEquals(1, created.participantCount());
        assertTrue(created.joinedByViewer());

        RawActivityPin joinViewRaw = new RawActivityPin(
            pinId, creatorId, "Aarav", null, "male", convId,
            "Need 1 player for badminton at 6 PM", "SPORTS",
            17.4326, 78.4071, "Jubilee Hills", 400.0, 1, 4, false,
            now.plusSeconds(10800), now
        );
        when(pinRepository.findActiveById(eq(pinId), eq(joinerId), anyDouble(), anyDouble(), any()))
            .thenReturn(Optional.of(joinViewRaw));
        when(relationshipAccessLookup.isBlockedEitherWay(joinerId, creatorId)).thenReturn(false);
        when(memberRepository.existsById(new ConversationMemberId(convId, joinerId))).thenReturn(false);
        when(pinRepository.countJoins(pinId)).thenReturn(2);

        var joined = pinService.joinPin(joinerId, pinId);
        assertEquals(convId, joined.conversationId());
        assertEquals(2, joined.participantCount());
        verify(pinRepository).addJoin(pinId, joinerId);
        verify(memberRepository).saveAndFlush(any(ConversationMember.class));
        verify(memberRepository).save(any(ConversationMember.class));

        when(pinRepository.findConversationIdByIdAndCreator(pinId, creatorId)).thenReturn(Optional.of(convId));
        when(pinRepository.deleteByIdAndCreator(pinId, creatorId)).thenReturn(1);
        pinService.deletePin(creatorId, pinId);
        verify(pinRepository).deletePinConversation(convId);

        when(pinRepository.updatePin(eq(pinId), eq(creatorId), eq("Updated badminton"), eq("SPORTS"), anyDouble(), anyDouble(), eq("Cubbon Park"), eq(6), any(), any()))
            .thenReturn(1);
        var updated = pinService.updatePin(
            creatorId,
            pinId,
            new UpdateActivityPinRequest("Updated badminton", "SPORTS", 12.976, 77.592, "Cubbon Park", 240, 6)
        );
        assertEquals("Need 1 player for badminton at 6 PM", created.title());
        assertEquals(convId, updated.conversationId());
    }
}
