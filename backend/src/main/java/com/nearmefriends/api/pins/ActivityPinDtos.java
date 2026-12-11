package com.nearmefriends.api.pins;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class ActivityPinDtos {

    private ActivityPinDtos() {
    }

    public enum PinCategory {
        CHAI_COFFEE,
        SPORTS,
        COWORK,
        HANGOUT,
        FOOD
    }

    public record CreateActivityPinRequest(
        @NotBlank(message = "Add a short micro-plan title")
        @Size(min = 3, max = 140, message = "Title must be between 3 and 140 characters")
        String title,
        @Size(max = 32, message = "Activity category must be 32 characters or fewer")
        String category,
        @NotNull(message = "Latitude is required")
        @DecimalMin("-90.0") @DecimalMax("90.0")
        Double latitude,
        @NotNull(message = "Longitude is required")
        @DecimalMin("-180.0") @DecimalMax("180.0")
        Double longitude,
        @Size(max = 120, message = "Area label too long")
        String areaLabel,
        @Min(value = 120, message = "Duration must be at least 2 hours")
        @Max(value = 240, message = "Duration cannot exceed 4 hours")
        Integer durationMinutes,
        @Min(value = 2, message = "Allow at least 2 participants")
        @Max(value = 20, message = "Max participants cannot exceed 20")
        Integer maxParticipants
    ) {
    }

    public record UpdateActivityPinRequest(
        @NotBlank(message = "Add a short micro-plan title")
        @Size(min = 3, max = 140, message = "Title must be between 3 and 140 characters")
        String title,
        @Size(max = 32, message = "Activity category must be 32 characters or fewer")
        String category,
        @DecimalMin("-90.0") @DecimalMax("90.0")
        Double latitude,
        @DecimalMin("-180.0") @DecimalMax("180.0")
        Double longitude,
        @Size(max = 120, message = "Area label too long")
        String areaLabel,
        @Min(value = 120, message = "Duration must be at least 2 hours")
        @Max(value = 240, message = "Duration cannot exceed 4 hours")
        Integer durationMinutes,
        @Min(value = 2, message = "Allow at least 2 participants")
        @Max(value = 20, message = "Max participants cannot exceed 20")
        Integer maxParticipants
    ) {
    }

    public record ActivityPinView(
        UUID id,
        UUID creatorId,
        String creatorDisplayName,
        String creatorAvatarUrl,
        String creatorGender,
        UUID conversationId,
        String title,
        String category,
        double approximateLatitude,
        double approximateLongitude,
        String areaLabel,
        String distanceLabel,
        int participantCount,
        int maxParticipants,
        boolean joinedByViewer,
        boolean mine,
        Instant expiresAt,
        Instant createdAt
    ) {
    }

    public record JoinActivityPinResponse(
        UUID pinId,
        UUID conversationId,
        int participantCount,
        boolean joined
    ) {
    }
}
