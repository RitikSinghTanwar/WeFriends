package com.nearmefriends.api.location;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationPreferencesRequest;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationRequest;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class LocationServiceTest {

    @Mock
    private LocationSharingPreferenceRepository preferenceRepository;
    @Mock
    private UserLocationRepository locationRepository;

    private LocationService locationService;

    @BeforeEach
    void setUp() {
        locationService = new LocationService(preferenceRepository, locationRepository);
    }

    @Test
    void rejectsLocationUpdateWhenSharingIsDisabled() {
        UUID userId = UUID.randomUUID();
        LocationSharingPreference pref = new LocationSharingPreference();
        pref.setUserId(userId);
        pref.setSharingEnabled(false);

        when(preferenceRepository.findById(userId)).thenReturn(Optional.of(pref));

        assertThrows(
            ForbiddenException.class,
            () -> locationService.updateMyLocation(userId, new UpdateLocationRequest(12.97, 77.59, 30))
        );
    }

    @Test
    void storesLocationWithTtlWhenSharingIsEnabled() {
        UUID userId = UUID.randomUUID();
        LocationSharingPreference pref = new LocationSharingPreference();
        pref.setUserId(userId);
        pref.setSharingEnabled(true);
        pref.setTtlMinutes(60);

        when(preferenceRepository.findById(userId)).thenReturn(Optional.of(pref));

        var res = locationService.updateMyLocation(userId, new UpdateLocationRequest(12.97, 77.59, 25));
        assertTrue(res.active());
        verify(locationRepository).upsertLocation(eq(userId), eq(12.97), eq(77.59), eq(25), any(Instant.class), any(Instant.class));
    }

    @Test
    void disablingSharingDeletesExistingLocation() {
        UUID userId = UUID.randomUUID();
        when(preferenceRepository.findById(userId)).thenReturn(Optional.empty());
        when(preferenceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(locationRepository.findActiveLocation(eq(userId), any())).thenReturn(Optional.empty());

        var res = locationService.updatePreferences(
            userId,
            new UpdateLocationPreferencesRequest(false, 10, LocationPrecisionMode.APPROXIMATE, 60)
        );
        assertFalse(res.sharingEnabled());
        verify(locationRepository).deleteByUserId(userId);
    }

    @Test
    void suppressesLocationInsideDeadZoneAndDeletesActiveCoordinates() {
        UUID userId = UUID.randomUUID();
        LocationDeadZoneRepository deadZoneRepo = org.mockito.Mockito.mock(LocationDeadZoneRepository.class);
        LocationService serviceWithZones = new LocationService(preferenceRepository, locationRepository, deadZoneRepo);

        LocationSharingPreference pref = new LocationSharingPreference();
        pref.setUserId(userId);
        pref.setSharingEnabled(true);
        pref.setTtlMinutes(60);

        when(preferenceRepository.findById(userId)).thenReturn(Optional.of(pref));
        when(deadZoneRepo.findMatchingEnabledZoneLabel(userId, 12.9716, 77.5946))
            .thenReturn(Optional.of("Home"));

        var res = serviceWithZones.updateMyLocation(userId, new UpdateLocationRequest(12.9716, 77.5946, 20));
        assertFalse(res.active());
        assertTrue(res.inDeadZone());
        org.junit.jupiter.api.Assertions.assertEquals("Home", res.deadZoneLabel());
        verify(locationRepository).deleteByUserId(userId);
    }
}

