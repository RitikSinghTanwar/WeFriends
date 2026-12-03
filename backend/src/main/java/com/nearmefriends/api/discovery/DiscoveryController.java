package com.nearmefriends.api.discovery;

import com.nearmefriends.api.discovery.DiscoveryDtos.DiscoveryFiltersResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbyMapResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbySearchResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.PeopleDirectoryResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.ProfileReactionRequest;
import com.nearmefriends.api.discovery.DiscoveryDtos.ProfileReactionResponse;
import com.nearmefriends.api.discovery.DiscoveryService.DiscoveryFilterParams;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/discovery")
public class DiscoveryController {

    private final DiscoveryService discoveryService;

    public DiscoveryController(DiscoveryService discoveryService) {
        this.discoveryService = discoveryService;
    }

    @GetMapping("/nearby")
    public NearbySearchResponse getNearbyCards(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(defaultValue = "10") int radiusKm,
        @RequestParam(required = false) String interest,
        @RequestParam(required = false) Integer minAge,
        @RequestParam(required = false) Integer maxAge,
        @RequestParam(required = false) String query,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return discoveryService.searchNearbyCards(
            principal.userId(),
            new DiscoveryFilterParams(radiusKm, interest, minAge, maxAge, query, page, size)
        );
    }

    @GetMapping("/nearby/map")
    public NearbyMapResponse getNearbyMap(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(defaultValue = "10") int radiusKm,
        @RequestParam(required = false) String interest,
        @RequestParam(required = false) Integer minAge,
        @RequestParam(required = false) Integer maxAge,
        @RequestParam(required = false) String query,
        @RequestParam(defaultValue = "50") int size
    ) {
        return discoveryService.searchNearbyMap(
            principal.userId(),
            new DiscoveryFilterParams(radiusKm, interest, minAge, maxAge, query, 0, size)
        );
    }

    @GetMapping("/filters")
    public DiscoveryFiltersResponse getFilters() {
        return discoveryService.getFiltersMetadata();
    }

    @GetMapping("/people")
    public PeopleDirectoryResponse searchPeople(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(required = false) String query,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return discoveryService.searchPeopleDirectory(principal.userId(), query, page, size);
    }

    @PostMapping("/profiles/{targetUserId}/reaction")
    public ProfileReactionResponse reactToProfile(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID targetUserId,
        @Valid @RequestBody ProfileReactionRequest request
    ) {
        return discoveryService.reactToProfile(principal.userId(), targetUserId, request.reaction());
    }
}

