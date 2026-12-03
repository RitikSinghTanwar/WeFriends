package com.nearmefriends.api.discovery;

import java.util.List;
import java.util.UUID;

public final class DiscoveryDtos {

    private DiscoveryDtos() {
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
        boolean isFriend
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

