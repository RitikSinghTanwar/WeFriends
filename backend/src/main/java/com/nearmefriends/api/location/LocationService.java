package com.nearmefriends.api.location;

import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.location.LocationDtos.LocationPreferencesResponse;
import com.nearmefriends.api.location.LocationDtos.LocationUpdateResponse;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationPreferencesRequest;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationRequest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class LocationService {

    private final LocationSharingPreferenceRepository preferenceRepository;
    private final UserLocationRepository locationRepository;

    public LocationService(
        LocationSharingPreferenceRepository preferenceRepository,
        UserLocationRepository locationRepository
    ) {
        this.preferenceRepository = preferenceRepository;
        this.locationRepository = locationRepository;
    }

    @Transactional(readOnly = true)
    public LocationPreferencesResponse getPreferences(UUID userId) {
        LocationSharingPreference pref = preferenceRepository.findById(userId)
            .orElseGet(() -> defaultPreference(userId));
        var active = locationRepository.findActiveLocation(userId, Instant.now());
        return new LocationPreferencesResponse(
            pref.isSharingEnabled(),
            pref.getDefaultRadiusKm(),
            pref.getPrecisionMode(),
            pref.getTtlMinutes(),
            active.isPresent(),
            active.map(UserLocationRepository.ActiveUserLocation::expiresAt).orElse(null)
        );
    }

    @Transactional
    public LocationPreferencesResponse updatePreferences(
        UUID userId,
        UpdateLocationPreferencesRequest request
    ) {
        LocationSharingPreference pref = preferenceRepository.findById(userId)
            .orElseGet(() -> defaultPreference(userId));
        pref.setSharingEnabled(request.sharingEnabled());
        pref.setDefaultRadiusKm(request.defaultRadiusKm());
        pref.setPrecisionMode(request.precisionMode());
        pref.setTtlMinutes(request.ttlMinutes());
        LocationSharingPreference saved = preferenceRepository.save(pref);

        if (!saved.isSharingEnabled()) {
            locationRepository.deleteByUserId(userId);
        }
        var active = locationRepository.findActiveLocation(userId, Instant.now());
        return new LocationPreferencesResponse(
            saved.isSharingEnabled(),
            saved.getDefaultRadiusKm(),
            saved.getPrecisionMode(),
            saved.getTtlMinutes(),
            active.isPresent(),
            active.map(UserLocationRepository.ActiveUserLocation::expiresAt).orElse(null)
        );
    }

    @Transactional
    public LocationUpdateResponse updateMyLocation(UUID userId, UpdateLocationRequest request) {
        LocationSharingPreference pref = preferenceRepository.findById(userId)
            .orElseGet(() -> defaultPreference(userId));
        if (!pref.isSharingEnabled()) {
            throw new ForbiddenException("Enable location sharing in preferences before updating location");
        }

        Instant now = Instant.now();
        Instant expiresAt = now.plus(pref.getTtlMinutes(), ChronoUnit.MINUTES);
        locationRepository.upsertLocation(
            userId,
            request.latitude(),
            request.longitude(),
            request.accuracyMeters(),
            now,
            expiresAt
        );
        return new LocationUpdateResponse(true, now, expiresAt);
    }

    @Transactional
    public void clearMyLocation(UUID userId) {
        locationRepository.deleteByUserId(userId);
    }

    @Scheduled(fixedDelay = 300_000L)
    @Transactional
    public void purgeExpiredLocations() {
        locationRepository.deleteExpired(Instant.now());
    }

    private LocationSharingPreference defaultPreference(UUID userId) {
        LocationSharingPreference pref = new LocationSharingPreference();
        pref.setUserId(userId);
        return pref;
    }
}

