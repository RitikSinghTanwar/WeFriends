package com.nearmefriends.api.discovery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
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

    private DiscoveryService discoveryService;

    @BeforeEach
    void setUp() {
        discoveryService = new DiscoveryService(
            locationRepository,
            discoveryRepository,
            interestService,
            mediaStorageService,
            relationshipAccessLookup,
            new RateLimitService()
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
}

