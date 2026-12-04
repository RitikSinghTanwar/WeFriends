package com.nearmefriends.api.discovery;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

public final class DiscoveryDtos {

    private DiscoveryDtos() {
    }

    public enum ProfileReactionType {
        LIKE,
        DISLIKE
    }

    public record ProfileReactionRequest(
        @NotNull(message = "Reaction is required")
        ProfileReactionType reaction
    ) {
    }

    public record ProfileReactionResponse(
        UUID targetUserId,
        ProfileReactionType reaction
    ) {
    }

    public record NearbyPersonCardDto(
        UUID userId,
        String displayName,
        Integer age,
        String distanceLabel,
        int approximateDistanceMeters,
        String bio,
        String avatarUrl,
        String areaLabel,
        String city,
        List<String> interests,
        List<String> sharedInterests,
        String availabilityStatus,
        boolean isFriend,
        String gender,
        String profession,
        String education,
        List<String> languages,
        String viewerReaction
    ) {
    }

    public record NearbyMapMarkerDto(
        UUID userId,
        String displayName,
        Integer age,
        double approximateLatitude,
        double approximateLongitude,
        String distanceLabel,
        String avatarUrl,
        String gender,
        List<String> sharedInterests
    ) {
    }

    public record NearbySearchResponse(
        List<NearbyPersonCardDto> items,
        int page,
        int size,
        int totalReturned
    ) {
    }

    public record NearbyMapResponse(
        double centerLatitude,
        double centerLongitude,
        int radiusKm,
        int totalNearbyCount,
        List<NearbyMapMarkerDto> markers
    ) {
    }

    public record DiscoveryFiltersResponse(
        int minRadiusKm,
        int maxRadiusKm,
        int defaultRadiusKm
    ) {
    }

    public record DirectoryPersonDto(
        UUID userId,
        String displayName,
        String gender,
        Integer age,
        String bio,
        String avatarUrl,
        String areaLabel,
        String city,
        List<String> interests,
        List<String> sharedInterests,
        boolean isFriend
    ) {
    }

    public record PeopleDirectoryResponse(
        List<DirectoryPersonDto> items,
        int page,
        int size,
        int totalReturned
    ) {
    }
}

