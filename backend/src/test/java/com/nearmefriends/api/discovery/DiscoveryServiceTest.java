package com.nearmefriends.api.discovery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.SocialEvents.ProfileLikedByUserEvent;
import com.nearmefriends.api.discovery.DiscoveryDtos.ProfileReactionType;
import com.nearmefriends.api.discovery.DiscoveryRepository.RawNearbyCandidate;
import com.nearmefriends.api.discovery.DiscoveryService.DiscoveryFilterParams;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.location.UserLocationRepository.ActiveUserLocation;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.security.RateLimitService;
import com.nearmefriends.api.storage.MediaStorageService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
class DiscoveryServiceTest {

    @Mock
    private UserLocationRepository locationRepository;
    @Mock
    private DiscoveryRepository discoveryRepository;
    @Mock
    private InterestService interestService;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private DiscoveryService discoveryService;

    @BeforeEach
    void setUp() {
        discoveryService = new DiscoveryService(
            locationRepository,
            discoveryRepository,
            interestService,
            mediaStorageService,
            relationshipAccessLookup,
            new RateLimitService(),
            eventPublisher
        );
    }

    @Test
    void requiresActiveViewerLocation() {
        UUID viewerId = UUID.randomUUID();
        when(locationRepository.findActiveLocation(eq(viewerId), any())).thenReturn(Optional.empty());

        assertThrows(
            BadRequestException.class,
            () -> discoveryService.searchNearbyCards(viewerId, new DiscoveryFilterParams(10, null, null, null, null, 0, 20))
        );
    }

    @Test
    void excludesBlockedAndFriendsOnlyNonFriendsAndNeverLeaksExactCoordinates() {
        UUID viewerId = UUID.randomUUID();
        UUID visibleId = UUID.randomUUID();
        UUID blockedId = UUID.randomUUID();
        UUID friendsOnlyId = UUID.randomUUID();

        when(locationRepository.findActiveLocation(eq(viewerId), any())).thenReturn(
            Optional.of(new ActiveUserLocation(viewerId, 12.9716, 77.5946, Instant.now().plusSeconds(600), Instant.now()))
        );

        double exactLat = 12.9781234;
        double exactLon = 77.6012345;
        when(discoveryRepository.findNearbyCandidates(eq(viewerId), anyDouble(), anyDouble(), anyDouble(), any(), anyInt()))
            .thenReturn(List.of(
                new RawNearbyCandidate(
                    visibleId, "Diya", LocalDate.now().minusYears(23), false,
                    "Photography", null, "Indiranagar", "Bengaluru", null,
                    ProfileVisibility.PUBLIC_NEARBY, exactLat, exactLon, 1234.0
                ),
                new RawNearbyCandidate(
                    blockedId, "Blocked", LocalDate.now().minusYears(25), true,
                    "Hidden", null, null, "Bengaluru", null,
                    ProfileVisibility.PUBLIC_NEARBY, 12.972, 77.595, 200.0
                ),
                new RawNearbyCandidate(
                    friendsOnlyId, "FriendOnly", LocalDate.now().minusYears(24), true,
                    "Friends", null, null, "Bengaluru", null,
                    ProfileVisibility.FRIENDS_ONLY, 12.973, 77.596, 300.0
                )
            ));

        when(discoveryRepository.findInterestNamesByUserIds(any())).thenReturn(
            Map.of(visibleId, List.of("Photography", "Coffee"))
        );
        when(interestService.getUserInterests(viewerId)).thenReturn(
            List.of(new InterestDto(UUID.randomUUID(), "coffee", "Coffee", "Social", "Coffee"))
        );
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, visibleId)).thenReturn(false);
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, blockedId)).thenReturn(true);
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, friendsOnlyId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(viewerId, friendsOnlyId)).thenReturn(false);

        var cards = discoveryService.searchNearbyCards(viewerId, new DiscoveryFilterParams(10, null, null, null, null, 0, 20));
        assertEquals(1, cards.items().size());
        assertEquals("Diya", cards.items().get(0).displayName());
        assertNull(cards.items().get(0).age());
        assertEquals(1200, cards.items().get(0).approximateDistanceMeters());
        assertEquals(List.of("Coffee"), cards.items().get(0).sharedInterests());

        var map = discoveryService.searchNearbyMap(viewerId, new DiscoveryFilterParams(10, null, null, null, null, 0, 20));
        assertEquals(1, map.markers().size());
        assertNotEquals(exactLat, map.markers().get(0).approximateLatitude());
        assertNotEquals(exactLon, map.markers().get(0).approximateLongitude());
    }

    @Test
    void allowsAllOverGlobalDiscoveryWithoutActiveViewerLocation() {
        UUID viewerId = UUID.randomUUID();
        UUID panIndiaId = UUID.randomUUID();
        when(locationRepository.findActiveLocation(eq(viewerId), any())).thenReturn(Optional.empty());
        when(discoveryRepository.findNearbyCandidates(eq(viewerId), anyDouble(), anyDouble(), eq(0.0), any(), anyInt(), eq(true)))
            .thenReturn(List.of(
                new RawNearbyCandidate(
                    panIndiaId, "Meera", LocalDate.now().minusYears(26), true,
                    "Building design systems in Mumbai", null, "Bandra", "Mumbai", "Available this week",
                    ProfileVisibility.PUBLIC_NEARBY, 19.0760, 72.8777, 845000.0,
                    "female", "Product Designer", "NID Ahmedabad", List.of("Hindi", "English", "Marathi"), null
                )
            ));
        when(discoveryRepository.findInterestNamesByUserIds(any())).thenReturn(
            Map.of(panIndiaId, List.of("Design", "Coffee"))
        );
        when(interestService.getUserInterests(viewerId)).thenReturn(List.of());
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, panIndiaId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(viewerId, panIndiaId)).thenReturn(false);

        var cards = discoveryService.searchNearbyCards(viewerId, new DiscoveryFilterParams(0, null, null, null, null, 0, 20));
        assertEquals(1, cards.items().size());
        assertEquals(1, cards.totalReturned());
        assertEquals("Mumbai", cards.items().get(0).city());
        assertEquals("Product Designer", cards.items().get(0).profession());
        assertEquals("NID Ahmedabad", cards.items().get(0).education());

        var map = discoveryService.searchNearbyMap(viewerId, new DiscoveryFilterParams(0, null, null, null, null, 0, 20));
        assertEquals(0, map.radiusKm());
        assertEquals(1, map.markers().size());

        when(discoveryRepository.findNearbyCandidates(eq(viewerId), anyDouble(), anyDouble(), eq(0.0), any(), anyInt(), eq(true)))
            .thenReturn(List.of(
                new RawNearbyCandidate(
                    panIndiaId, "Meera", LocalDate.now().minusYears(26), true,
                    "Building design systems", null, "Bandra", "Mumbai", "Available this week",
                    ProfileVisibility.PUBLIC_NEARBY, 19.0760, 72.8777, 845000.0,
                    "female", "Product Designer", "NID Ahmedabad", List.of("Hindi", "English"), null, "meera_des"
                )
            ));
        var byUsername = discoveryService.searchNearbyMap(viewerId, new DiscoveryFilterParams(0, null, null, null, "@meera_des", 0, 20));
        assertEquals(1, byUsername.markers().size());
        var byCity = discoveryService.searchNearbyMap(viewerId, new DiscoveryFilterParams(0, null, null, null, "bandra", 0, 20));
        assertEquals(1, byCity.markers().size());
    }

    @Test
    void reactToProfileEmitsEventForLikeOnly() {
        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(discoveryRepository.isActiveUser(targetId)).thenReturn(true);
        when(relationshipAccessLookup.isBlockedEitherWay(actorId, targetId)).thenReturn(false);

        var likeResp = discoveryService.reactToProfile(actorId, targetId, ProfileReactionType.LIKE);
        assertEquals(ProfileReactionType.LIKE, likeResp.reaction());
        verify(discoveryRepository).upsertProfileReaction(actorId, targetId, "LIKE");
        verify(eventPublisher).publishEvent(new ProfileLikedByUserEvent(actorId, targetId));

        var dislikeResp = discoveryService.reactToProfile(actorId, targetId, ProfileReactionType.DISLIKE);
        assertEquals(ProfileReactionType.DISLIKE, dislikeResp.reaction());
        verify(discoveryRepository).upsertProfileReaction(actorId, targetId, "DISLIKE");
        verify(eventPublisher, never()).publishEvent(new ProfileLikedByUserEvent(targetId, actorId));
    }
}

