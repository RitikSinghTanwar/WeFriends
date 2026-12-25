package com.nearmefriends.api.sketchmatch;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class MysterySketchDtos {

    private MysterySketchDtos() {
    }

    public record JoinSketchQueueRequest(
        Integer radiusKm
    ) {
    }

    public record AppendStrokeRequest(
        @NotBlank(message = "Stroke payload is required")
        @Size(max = 16384, message = "Single stroke payload too large")
        String strokeJson
    ) {
    }

    public record VoteRevealRequest(
        @NotNull(message = "Reveal vote is required")
        Boolean reveal
    ) {
    }

    public record RevealedPartnerSummary(
        UUID userId,
        String displayName,
        String username,
        Integer age,
        String bio,
        String avatarUrl,
        String gender,
        String areaLabel,
        String city,
        String distanceLabel,
        List<String> interests,
        boolean isFriend
    ) {
    }

    public record MysterySketchView(
        UUID id,
        MysterySketchStatus status,
        String prompt,
        String strokesJson,
        String myRole,
        boolean partnerJoined,
        Boolean myRevealVote,
        Boolean partnerRevealVote,
        UUID conversationId,
        int radiusKm,
        Instant drawingEndsAt,
        Instant expiresAt,
        Instant createdAt,
        RevealedPartnerSummary partnerProfile
    ) {
    }

    public record CurrentSketchResponse(
        MysterySketchView session
    ) {
    }
}
