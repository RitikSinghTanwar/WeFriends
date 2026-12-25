package com.nearmefriends.api.makeover;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AvatarMakeoverDtos {

    private AvatarMakeoverDtos() {
    }

    public record SendAvatarMakeoverRequest(
        @NotBlank(message = "Drawing strokes are required")
        @Size(max = 65536, message = "Drawing payload is too large")
        String strokesJson
    ) {
    }

    public record AvatarMakeoverView(
        UUID id,
        UUID targetUserId,
        UUID artistUserId,
        String artistDisplayName,
        String artistUsername,
        String artistAvatarUrl,
        String artistGender,
        String strokesJson,
        AvatarMakeoverStatus status,
        Instant expiresAt,
        Instant createdAt
    ) {
    }

    public record MyAvatarMakeoversResponse(
        AvatarMakeoverView active,
        List<AvatarMakeoverView> pending
    ) {
    }

    public record UserActiveMakeoverResponse(
        AvatarMakeoverView active,
        boolean canDoodleAvatar
    ) {
    }

    public record ActiveAvatarMakeoverSummary(
        UUID targetUserId,
        UUID makeoverId,
        UUID artistUserId,
        String artistDisplayName,
        String artistUsername,
        String strokesJson,
        Instant expiresAt
    ) {
    }
}
