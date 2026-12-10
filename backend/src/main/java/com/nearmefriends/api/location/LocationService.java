package com.nearmefriends.api.location;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.location.LocationDtos.CreateDeadZoneRequest;
import com.nearmefriends.api.location.LocationDtos.DeadZoneView;
import com.nearmefriends.api.location.LocationDtos.LocationPreferencesResponse;
import com.nearmefriends.api.location.LocationDtos.LocationUpdateResponse;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationPreferencesRequest;
import com.nearmefriends.api.location.LocationDtos.UpdateLocationRequest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class LocationService {

    private static final int MAX_DEAD_ZONES_PER_USER = 2;

    private final LocationSharingPreferenceRepository preferenceRepository;
    private final UserLocationRepository locationRepository;
    private final LocationDeadZoneRepository deadZoneRepository;

    public LocationService(
        LocationSharingPreferenceRepository preferenceRepository,
        UserLocationRepository locationRepository
    ) {
        this(preferenceRepository, locationRepository, null);
    }

    @Autowired
    public LocationService(
        LocationSharingPreferenceRepository preferenceRepository,
        UserLocationRepository locationRepository,
        @Autowired(required = false) LocationDeadZoneRepository deadZoneRepository
    ) {
        this.preferenceRepository = preferenceRepository;
        this.locationRepository = locationRepository;
        this.deadZoneRepository = deadZoneRepository;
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
        if (deadZoneRepository != null) {
            var matchedZone = deadZoneRepository.findMatchingEnabledZoneLabel(
                userId,
                request.latitude(),
                request.longitude()
            );
            if (matchedZone.isPresent()) {
                locationRepository.deleteByUserId(userId);
                return new LocationUpdateResponse(false, now, null, true, matchedZone.get());
            }
        }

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

    @Transactional(readOnly = true)
    public List<DeadZoneView> listDeadZones(UUID userId) {
        if (deadZoneRepository == null) {
            return List.of();
        }
        return deadZoneRepository.findByUserId(userId);
    }

    @Transactional
    public DeadZoneView createDeadZone(UUID userId, CreateDeadZoneRequest request) {
        if (deadZoneRepository == null) {
            throw new IllegalStateException("Dead zone storage is not configured");
        }
        if (deadZoneRepository.countByUserId(userId) >= MAX_DEAD_ZONES_PER_USER) {
            throw new BadRequestException("You can configure up to 2 privacy dead zones");
        }
        int radius = request.radiusMeters() != null ? request.radiusMeters() : 300;
        String label = request.label() != null ? request.label().trim() : "Private Zone";
        return deadZoneRepository.insert(userId, label, request.latitude(), request.longitude(), radius);
    }

    @Transactional
    public DeadZoneView toggleDeadZone(UUID userId, UUID zoneId) {
        if (deadZoneRepository == null) {
            throw new IllegalStateException("Dead zone storage is not configured");
        }
        return deadZoneRepository.toggleEnabled(userId, zoneId)
            .orElseThrow(() -> new NotFoundException("Dead zone not found"));
    }

    @Transactional
    public void deleteDeadZone(UUID userId, UUID zoneId) {
        if (deadZoneRepository == null) {
            return;
        }
        if (deadZoneRepository.deleteByIdAndUserId(userId, zoneId) == 0) {
            throw new NotFoundException("Dead zone not found");
        }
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

