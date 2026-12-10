package com.nearmefriends.api.discovery;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.ProfileLikedByUserEvent;
import com.nearmefriends.api.discovery.DiscoveryDtos.DirectoryPersonDto;
import com.nearmefriends.api.discovery.DiscoveryDtos.DiscoveryFiltersResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbyMapMarkerDto;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbyMapResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbyPersonCardDto;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbySearchResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.PeopleDirectoryResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.ProfileReactionResponse;
import com.nearmefriends.api.discovery.DiscoveryDtos.ProfileReactionType;
import com.nearmefriends.api.discovery.DiscoveryRepository.RawDirectoryCandidate;
import com.nearmefriends.api.discovery.DiscoveryRepository.RawNearbyCandidate;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.location.LocationPrivacyHelper;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.security.RateLimitService;
import com.nearmefriends.api.storage.MediaStorageService;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class DiscoveryService {

    private static final int MAX_RADIUS_KM = 50;
    private static final int MAX_PAGE_SIZE = 50;
    private static final double DEFAULT_INDIA_LAT = 20.5937;
    private static final double DEFAULT_INDIA_LON = 78.9629;

    private final UserLocationRepository locationRepository;
    private final DiscoveryRepository discoveryRepository;
    private final InterestService interestService;
    private final MediaStorageService mediaStorageService;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final RateLimitService rateLimitService;
    private final ApplicationEventPublisher eventPublisher;

    public DiscoveryService(
        UserLocationRepository locationRepository,
        DiscoveryRepository discoveryRepository,
        InterestService interestService,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup,
        RateLimitService rateLimitService
    ) {
        this(
            locationRepository,
            discoveryRepository,
            interestService,
            mediaStorageService,
            relationshipAccessLookup,
            rateLimitService,
            null
        );
    }

    @Autowired
    public DiscoveryService(
        UserLocationRepository locationRepository,
        DiscoveryRepository discoveryRepository,
        InterestService interestService,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup,
        RateLimitService rateLimitService,
        ApplicationEventPublisher eventPublisher
    ) {
        this.locationRepository = locationRepository;
        this.discoveryRepository = discoveryRepository;
        this.interestService = interestService;
        this.mediaStorageService = mediaStorageService;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.rateLimitService = rateLimitService;
        this.eventPublisher = eventPublisher;
    }

    public record DiscoveryFilterParams(
        int radiusKm,
        String interest,
        Integer minAge,
        Integer maxAge,
        String query,
        int page,
        int size
    ) {
    }

    @Transactional(readOnly = true)
    public NearbySearchResponse searchNearbyCards(UUID viewerId, DiscoveryFilterParams params) {
        var context = prepareSearch(viewerId, params);
        int offset = Math.max(0, params.page()) * context.clampedSize();
        List<NearbyPersonCardDto> pageItems = context.filtered().stream()
            .skip(offset)
            .limit(context.clampedSize())
            .map(c -> toCardDto(viewerId, c, context.interestMap(), context.viewerInterests()))
            .toList();

        return new NearbySearchResponse(pageItems, Math.max(0, params.page()), context.clampedSize(), context.filtered().size());
    }

    @Transactional(readOnly = true)
    public NearbyMapResponse searchNearbyMap(UUID viewerId, DiscoveryFilterParams params) {
        var context = prepareSearch(viewerId, params);
        Instant now = Instant.now();
        List<NearbyMapMarkerDto> markers = context.filtered().stream()
            .filter(c -> c.exactDistanceMeters() >= 0)
            .limit(context.clampedSize())
            .map(c -> toMapMarkerDto(c, context.interestMap(), context.viewerInterests(), now))
            .toList();

        var center = LocationPrivacyHelper.privacySafePoint(
            viewerId,
            context.viewerLat(),
            context.viewerLon(),
            now
        );
        return new NearbyMapResponse(
            center.latitude(),
            center.longitude(),
            context.clampedRadiusKm(),
            context.filtered().size(),
            markers
        );
    }

    @Transactional
    public ProfileReactionResponse reactToProfile(
        UUID actorId,
        UUID targetUserId,
        ProfileReactionType reaction
    ) {
        if (actorId.equals(targetUserId)) {
            throw new BadRequestException("Cannot react to your own profile");
        }
        if (reaction == null) {
            throw new BadRequestException("Reaction type is required");
        }
        if (!discoveryRepository.isActiveUser(targetUserId)) {
            throw new NotFoundException("User not found");
        }
        if (relationshipAccessLookup.isBlockedEitherWay(actorId, targetUserId)) {
            throw new ForbiddenException("Cannot react to this profile");
        }

        discoveryRepository.upsertProfileReaction(actorId, targetUserId, reaction.name());
        if (reaction == ProfileReactionType.LIKE && eventPublisher != null) {
            eventPublisher.publishEvent(new ProfileLikedByUserEvent(actorId, targetUserId));
        }
        return new ProfileReactionResponse(targetUserId, reaction);
    }

    public DiscoveryFiltersResponse getFiltersMetadata() {
        return new DiscoveryFiltersResponse(1, MAX_RADIUS_KM, 10);
    }

    @Transactional(readOnly = true)
    public PeopleDirectoryResponse searchPeopleDirectory(UUID viewerId, String query, int page, int size) {
        rateLimitService.checkLimit("discovery-people", viewerId.toString(), 40, Duration.ofMinutes(1));
        int clampedSize = Math.max(1, Math.min(MAX_PAGE_SIZE, size > 0 ? size : 20));
        int clampedPage = Math.max(0, page);
        List<RawDirectoryCandidate> raw = discoveryRepository.findDiscoverablePeople(viewerId, query, 100);
        List<UUID> candidateIds = raw.stream().map(RawDirectoryCandidate::userId).toList();
        Map<UUID, List<String>> interestMap = discoveryRepository.findInterestNamesByUserIds(candidateIds);
        Set<String> viewerInterests = interestService.getUserInterests(viewerId).stream()
            .map(InterestDto::name)
            .collect(Collectors.toSet());

        List<DirectoryPersonDto> filtered = raw.stream()
            .filter(c -> !relationshipAccessLookup.isBlockedEitherWay(viewerId, c.userId()))
            .filter(c -> c.profileVisibility() != ProfileVisibility.FRIENDS_ONLY
                || relationshipAccessLookup.areFriends(viewerId, c.userId()))
            .map(c -> {
                List<String> interests = interestMap.getOrDefault(c.userId(), List.of());
                List<String> shared = interests.stream().filter(viewerInterests::contains).toList();
                Integer age = c.showAge() ? calculateAge(c.dateOfBirth()) : null;
                boolean isFriend = relationshipAccessLookup.areFriends(viewerId, c.userId());
                return new DirectoryPersonDto(
                    c.userId(),
                    c.displayName(),
                    c.gender(),
                    age,
                    c.bio(),
                    mediaStorageService.resolveMediaUrl(c.avatarKey()),
                    c.areaLabel(),
                    c.city(),
                    interests,
                    shared,
                    isFriend
                );
            })
            .toList();

        int offset = clampedPage * clampedSize;
        List<DirectoryPersonDto> pageItems = filtered.stream()
            .skip(offset)
            .limit(clampedSize)
            .toList();

        return new PeopleDirectoryResponse(pageItems, clampedPage, clampedSize, filtered.size());
    }

    private record PreparedSearch(
        double viewerLat,
        double viewerLon,
        int clampedRadiusKm,
        int clampedSize,
        List<RawNearbyCandidate> filtered,
        Map<UUID, List<String>> interestMap,
        Set<String> viewerInterests
    ) {
    }

    private PreparedSearch prepareSearch(UUID viewerId, DiscoveryFilterParams params) {
        rateLimitService.checkLimit("discovery", viewerId.toString(), 30, Duration.ofMinutes(1));

        Instant now = Instant.now();
        boolean globalScope = params.radiusKm() <= 0;
        var viewerLocationOpt = locationRepository.findActiveLocation(viewerId, now);
        if (!globalScope && viewerLocationOpt.isEmpty()) {
            throw new BadRequestException(
                "Enable location sharing and share your foreground location to discover people nearby"
            );
        }

        double viewerLat = viewerLocationOpt.map(v -> v.latitude()).orElse(DEFAULT_INDIA_LAT);
        double viewerLon = viewerLocationOpt.map(v -> v.longitude()).orElse(DEFAULT_INDIA_LON);
        int clampedRadiusKm = globalScope ? 0 : Math.max(1, Math.min(MAX_RADIUS_KM, params.radiusKm()));
        int clampedSize = Math.max(1, Math.min(MAX_PAGE_SIZE, params.size() > 0 ? params.size() : 20));

        List<RawNearbyCandidate> raw = globalScope
            ? discoveryRepository.findNearbyCandidates(viewerId, viewerLat, viewerLon, 0.0, now, 200, true)
            : discoveryRepository.findNearbyCandidates(
                viewerId,
                viewerLat,
                viewerLon,
                clampedRadiusKm * 1000.0,
                now,
                200
            );

        List<UUID> candidateIds = raw.stream().map(RawNearbyCandidate::userId).toList();
        Map<UUID, List<String>> interestMap = discoveryRepository.findInterestNamesByUserIds(candidateIds);
        Set<String> viewerInterests = interestService.getUserInterests(viewerId).stream()
            .map(InterestDto::name)
            .collect(Collectors.toSet());

        List<RawNearbyCandidate> filtered = raw.stream()
            .filter(c -> !relationshipAccessLookup.isBlockedEitherWay(viewerId, c.userId()))
            .filter(c -> c.profileVisibility() != ProfileVisibility.FRIENDS_ONLY
                || relationshipAccessLookup.areFriends(viewerId, c.userId()))
            .filter(c -> matchesFilters(c, interestMap.getOrDefault(c.userId(), List.of()), params))
            .toList();

        return new PreparedSearch(
            viewerLat,
            viewerLon,
            clampedRadiusKm,
            clampedSize,
            filtered,
            interestMap,
            viewerInterests
        );
    }

    private boolean matchesFilters(
        RawNearbyCandidate candidate,
        List<String> candidateInterests,
        DiscoveryFilterParams params
    ) {
        int age = calculateAge(candidate.dateOfBirth());
        if (params.minAge() != null && age < params.minAge()) {
            return false;
        }
        if (params.maxAge() != null && age > params.maxAge()) {
            return false;
        }
        if (params.interest() != null && !params.interest().isBlank() && !"All".equalsIgnoreCase(params.interest())) {
            String target = params.interest().trim().toLowerCase(Locale.ROOT);
            boolean hasInterest = candidateInterests.stream()
                .anyMatch(i -> i.toLowerCase(Locale.ROOT).equals(target));
            if (!hasInterest) {
                return false;
            }
        }
        if (params.query() != null && !params.query().isBlank()) {
            String rawQuery = params.query().trim().toLowerCase(Locale.ROOT);
            String q = rawQuery.startsWith("@") ? rawQuery.substring(1).trim() : rawQuery;
            if (q.isEmpty()) {
                return true;
            }
            boolean nameMatch = candidate.displayName().toLowerCase(Locale.ROOT).contains(q);
            boolean usernameMatch = candidate.username() != null
                && candidate.username().toLowerCase(Locale.ROOT).contains(q);
            boolean bioMatch = candidate.bio() != null && candidate.bio().toLowerCase(Locale.ROOT).contains(q);
            boolean interestMatch = candidateInterests.stream().anyMatch(i -> i.toLowerCase(Locale.ROOT).contains(q));
            boolean cityMatch = candidate.city() != null && candidate.city().toLowerCase(Locale.ROOT).contains(q);
            boolean areaMatch = candidate.areaLabel() != null && candidate.areaLabel().toLowerCase(Locale.ROOT).contains(q);
            return nameMatch || usernameMatch || bioMatch || interestMatch || cityMatch || areaMatch;
        }
        return true;
    }

    private NearbyPersonCardDto toCardDto(
        UUID viewerId,
        RawNearbyCandidate candidate,
        Map<UUID, List<String>> interestMap,
        Set<String> viewerInterests
    ) {
        List<String> interests = interestMap.getOrDefault(candidate.userId(), List.of());
        List<String> shared = interests.stream().filter(viewerInterests::contains).toList();
        boolean hasExactDistance = candidate.exactDistanceMeters() >= 0;
        int coarsenedMeters = hasExactDistance
            ? LocationPrivacyHelper.coarsenDistanceMeters(candidate.exactDistanceMeters())
            : 0;
        String distanceLabel = hasExactDistance
            ? LocationPrivacyHelper.formatApproximateDistance(coarsenedMeters)
            : (candidate.city() != null && !candidate.city().isBlank() ? candidate.city() : "All over");
        Integer age = candidate.showAge() ? calculateAge(candidate.dateOfBirth()) : null;
        boolean isFriend = relationshipAccessLookup.areFriends(viewerId, candidate.userId());

        return new NearbyPersonCardDto(
            candidate.userId(),
            candidate.displayName(),
            age,
            distanceLabel,
            coarsenedMeters,
            candidate.bio(),
            mediaStorageService.resolveMediaUrl(candidate.avatarKey()),
            candidate.areaLabel(),
            candidate.city(),
            interests,
            shared,
            candidate.availabilityStatus(),
            isFriend,
            candidate.gender(),
            candidate.profession(),
            candidate.education(),
            candidate.languages() != null ? candidate.languages() : List.of(),
            candidate.viewerReaction()
        );
    }

    private NearbyMapMarkerDto toMapMarkerDto(
        RawNearbyCandidate candidate,
        Map<UUID, List<String>> interestMap,
        Set<String> viewerInterests,
        Instant now
    ) {
        List<String> interests = interestMap.getOrDefault(candidate.userId(), List.of());
        List<String> shared = interests.stream().filter(viewerInterests::contains).toList();
        int coarsenedMeters = LocationPrivacyHelper.coarsenDistanceMeters(candidate.exactDistanceMeters());
        var safePoint = LocationPrivacyHelper.privacySafePoint(
            candidate.userId(),
            candidate.exactLatitude(),
            candidate.exactLongitude(),
            now
        );
        Integer age = candidate.showAge() ? calculateAge(candidate.dateOfBirth()) : null;

        return new NearbyMapMarkerDto(
            candidate.userId(),
            candidate.displayName(),
            age,
            safePoint.latitude(),
            safePoint.longitude(),
            LocationPrivacyHelper.formatApproximateDistance(coarsenedMeters),
            mediaStorageService.resolveMediaUrl(candidate.avatarKey()),
            candidate.gender(),
            shared
        );
    }

    private int calculateAge(LocalDate dob) {
        return Period.between(dob, LocalDate.now(ZoneOffset.UTC)).getYears();
    }
}

