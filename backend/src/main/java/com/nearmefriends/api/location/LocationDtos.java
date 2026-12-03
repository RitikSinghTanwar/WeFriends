package com.nearmefriends.api.location;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;

public final class LocationDtos {

    private LocationDtos() {
    }

    public record UpdateLocationRequest(
        @NotNull(message = "Latitude is required")
        @DecimalMin(value = "-90.0", message = "Latitude must be >= -90")
        @DecimalMax(value = "90.0", message = "Latitude must be <= 90")
        Double latitude,

        @NotNull(message = "Longitude is required")
        @DecimalMin(value = "-180.0", message = "Longitude must be >= -180")
        @DecimalMax(value = "180.0", message = "Longitude must be <= 180")
        Double longitude,

        @Min(value = 1, message = "Accuracy must be positive")
        @Max(value = 50000, message = "Accuracy out of bounds")
        Integer accuracyMeters
    ) {
    }

    public record UpdateLocationPreferencesRequest(
        boolean sharingEnabled,

        @Min(value = 1, message = "Radius must be at least 1 km")
        @Max(value = 50, message = "Radius cannot exceed 50 km")
        int defaultRadiusKm,

        @NotNull(message = "Precision mode is required")
        LocationPrecisionMode precisionMode,

        @Min(value = 15, message = "TTL must be at least 15 minutes")
        @Max(value = 240, message = "TTL cannot exceed 240 minutes")
        int ttlMinutes
    ) {
    }

    public record LocationPreferencesResponse(
        boolean sharingEnabled,
        int defaultRadiusKm,
        LocationPrecisionMode precisionMode,
        int ttlMinutes,
        boolean hasActiveLocation,
        Instant expiresAt
    ) {
    }

    public record LocationUpdateResponse(
        boolean active,
        Instant updatedAt,
        Instant expiresAt
    ) {
    }
}

