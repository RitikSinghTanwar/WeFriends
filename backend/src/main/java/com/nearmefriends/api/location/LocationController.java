package com.nearmefriends.api.location;

import com.nearmefriends.api.location.LocationDtos.LocationPreferencesResponse;
import com.nearmefriends.api.location.LocationDtos.LocationUpdateResponse;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationPreferencesRequest;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/location")
public class LocationController {

    private final LocationService locationService;

    public LocationController(LocationService locationService) {
        this.locationService = locationService;
    }

    @GetMapping("/preferences")
    public LocationPreferencesResponse getPreferences(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return locationService.getPreferences(principal.userId());
    }

    @PutMapping("/preferences")
    public LocationPreferencesResponse updatePreferences(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody UpdateLocationPreferencesRequest request
    ) {
        return locationService.updatePreferences(principal.userId(), request);
    }

    @PutMapping("/me")
    public LocationUpdateResponse updateMyLocation(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody UpdateLocationRequest request
    ) {
        return locationService.updateMyLocation(principal.userId(), request);
    }

    @DeleteMapping("/me")
    public ResponseEntity<Void> deleteMyLocation(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        locationService.clearMyLocation(principal.userId());
        return ResponseEntity.noContent().build();
    }
}

