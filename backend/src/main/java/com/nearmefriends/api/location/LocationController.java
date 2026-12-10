package com.nearmefriends.api.location;

import com.nearmefriends.api.location.LocationDtos.CreateDeadZoneRequest;
import com.nearmefriends.api.location.LocationDtos.DeadZoneView;
import com.nearmefriends.api.location.LocationDtos.LocationPreferencesResponse;
import com.nearmefriends.api.location.LocationDtos.LocationUpdateResponse;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationPreferencesRequest;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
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

    @GetMapping("/dead-zones")
    public List<DeadZoneView> listDeadZones(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return locationService.listDeadZones(principal.userId());
    }

    @PostMapping("/dead-zones")
    public ResponseEntity<DeadZoneView> createDeadZone(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreateDeadZoneRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(locationService.createDeadZone(principal.userId(), request));
    }

    @PatchMapping("/dead-zones/{zoneId}/toggle")
    public DeadZoneView toggleDeadZone(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID zoneId
    ) {
        return locationService.toggleDeadZone(principal.userId(), zoneId);
    }

    @DeleteMapping("/dead-zones/{zoneId}")
    public ResponseEntity<Void> deleteDeadZone(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID zoneId
    ) {
        locationService.deleteDeadZone(principal.userId(), zoneId);
        return ResponseEntity.noContent().build();
    }
}

