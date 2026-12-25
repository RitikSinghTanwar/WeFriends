package com.nearmefriends.api.makeover;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.ProfileUpdatedEvent;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.ActiveAvatarMakeoverSummary;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.AvatarMakeoverView;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.MyAvatarMakeoversResponse;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.UserActiveMakeoverResponse;
import com.nearmefriends.api.notification.NotificationService;
import com.nearmefriends.api.notification.NotificationType;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.sketchmatch.MysterySketchRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
@Profile("!dev-no-db")
public class AvatarMakeoverService {

    private static final int MAX_PENDING_PER_USER = 12;
    private static final int MAX_STROKE_JSON_BYTES = 65536;
    private static final long ACTIVE_DURATION_HOURS = 24;

    private final AvatarMakeoverRepository makeoverRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final MediaStorageService mediaStorageService;
    private final NotificationService notificationService;
    private final MysterySketchRepository mysterySketchRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    public AvatarMakeoverService(
        AvatarMakeoverRepository makeoverRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        NotificationService notificationService,
        MysterySketchRepository mysterySketchRepository
    ) {
        this(
            makeoverRepository,
            userRepository,
            profileRepository,
            relationshipAccessLookup,
            mediaStorageService,
            notificationService,
            mysterySketchRepository,
            null
        );
    }

    @Autowired
    public AvatarMakeoverService(
        AvatarMakeoverRepository makeoverRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        NotificationService notificationService,
        @Autowired(required = false) MysterySketchRepository mysterySketchRepository,
        @Autowired(required = false) ApplicationEventPublisher eventPublisher
    ) {
        this.makeoverRepository = makeoverRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.mediaStorageService = mediaStorageService;
        this.notificationService = notificationService;
        this.mysterySketchRepository = mysterySketchRepository;
        this.eventPublisher = eventPublisher;
        this.objectMapper = new ObjectMapper();
    }

    @Transactional
    public AvatarMakeoverView sendMakeover(UUID artistId, UUID targetUserId, String rawStrokesJson) {
        if (artistId.equals(targetUserId)) {
            throw new BadRequestException("You cannot send an avatar makeover to yourself");
        }
        User artist = findActiveUserOrThrow(artistId);
        findActiveUserOrThrow(targetUserId);

        if (relationshipAccessLookup.isBlockedEitherWay(artistId, targetUserId)) {
            throw new ForbiddenException("Cannot send an avatar makeover to this user");
        }

        if (!canDoodleTargetAvatar(artistId, targetUserId)) {
            throw new ForbiddenException("You can only doodle avatars for Friends or Mystery Sketch matches");
        }

        String normalizedStrokes = validateAndNormalizeStrokesJson(rawStrokesJson);

        AvatarMakeover entity = makeoverRepository
            .findFirstByTargetUserIdAndArtistUserIdAndStatus(
                targetUserId,
                artistId,
                AvatarMakeoverStatus.PENDING
            )
            .orElseGet(() -> {
                List<AvatarMakeover> existingPending = makeoverRepository
                    .findByTargetUserIdAndStatusOrderByCreatedAtDesc(targetUserId, AvatarMakeoverStatus.PENDING);
                if (existingPending.size() >= MAX_PENDING_PER_USER) {
                    AvatarMakeover oldest = existingPending.get(existingPending.size() - 1);
                    oldest.setStatus(AvatarMakeoverStatus.DISMISSED);
                    makeoverRepository.save(oldest);
                }
                AvatarMakeover created = new AvatarMakeover();
                created.setTargetUserId(targetUserId);
                created.setArtistUserId(artistId);
                created.setStatus(AvatarMakeoverStatus.PENDING);
                return created;
            });

        entity.setStrokesJson(normalizedStrokes);
        entity.setExpiresAt(null);
        AvatarMakeover saved = makeoverRepository.save(entity);

        UserProfile artistProfile = profileRepository.findById(artistId).orElse(null);
        String artistName = artistProfile != null ? artistProfile.getDisplayName() : artist.getFullName();

        notificationService.createAndDeliver(
            targetUserId,
            artistId,
            NotificationType.AVATAR_MAKEOVER,
            "AVATAR_MAKEOVER",
            saved.getId(),
            "Doodled your avatar!",
            artistName + " drew a makeover on your avatar. Tap to preview & wear for 24h."
        );

        return toView(saved, Map.of(artistId, artist), artistProfile != null ? Map.of(artistId, artistProfile) : Map.of());
    }

    @Transactional
    public MyAvatarMakeoversResponse getMyMakeovers(UUID userId) {
        findActiveUserOrThrow(userId);
        Instant now = Instant.now();
        makeoverRepository.expireElapsedMakeovers(now);

        List<AvatarMakeover> activeList = makeoverRepository.findCurrentActiveForUser(userId, now);
        AvatarMakeover activeEntity = activeList.isEmpty() ? null : activeList.get(0);
        List<AvatarMakeover> pendingEntities = makeoverRepository
            .findByTargetUserIdAndStatusOrderByCreatedAtDesc(userId, AvatarMakeoverStatus.PENDING);

        List<UUID> artistIds = new java.util.ArrayList<>();
        if (activeEntity != null) {
            artistIds.add(activeEntity.getArtistUserId());
        }
        pendingEntities.forEach(m -> artistIds.add(m.getArtistUserId()));

        Map<UUID, User> users = loadUsers(artistIds);
        Map<UUID, UserProfile> profiles = loadProfiles(artistIds);

        AvatarMakeoverView activeView = activeEntity != null ? toView(activeEntity, users, profiles) : null;
        List<AvatarMakeoverView> pendingViews = pendingEntities.stream()
            .filter(m -> !relationshipAccessLookup.isBlockedEitherWay(userId, m.getArtistUserId()))
            .map(m -> toView(m, users, profiles))
            .toList();

        return new MyAvatarMakeoversResponse(activeView, pendingViews);
    }

    @Transactional
    public UserActiveMakeoverResponse getUserActiveMakeover(UUID viewerId, UUID targetUserId) {
        findActiveUserOrThrow(targetUserId);
        if (relationshipAccessLookup.isBlockedEitherWay(viewerId, targetUserId)) {
            throw new ForbiddenException("Profile unavailable");
        }
        Instant now = Instant.now();
        makeoverRepository.expireElapsedMakeovers(now);

        List<AvatarMakeover> activeList = makeoverRepository.findCurrentActiveForUser(targetUserId, now);
        AvatarMakeoverView activeView = null;
        if (!activeList.isEmpty()) {
            AvatarMakeover active = activeList.get(0);
            Map<UUID, User> users = loadUsers(List.of(active.getArtistUserId()));
            Map<UUID, UserProfile> profiles = loadProfiles(List.of(active.getArtistUserId()));
            activeView = toView(active, users, profiles);
        }
        boolean canDoodle = !viewerId.equals(targetUserId) && canDoodleTargetAvatar(viewerId, targetUserId);
        return new UserActiveMakeoverResponse(activeView, canDoodle);
    }

    @Transactional(readOnly = true)
    public List<ActiveAvatarMakeoverSummary> listAllActiveMakeovers(UUID viewerId) {
        Instant now = Instant.now();
        List<AvatarMakeover> activeList = makeoverRepository.findAllCurrentlyActive(now);
        if (activeList.isEmpty()) {
            return List.of();
        }

        // Deduplicate by targetUserId preserving latest updated
        Map<UUID, AvatarMakeover> deduped = new LinkedHashMap<>();
        for (AvatarMakeover m : activeList) {
            deduped.putIfAbsent(m.getTargetUserId(), m);
        }

        Set<UUID> artistIds = deduped.values().stream()
            .map(AvatarMakeover::getArtistUserId)
            .collect(Collectors.toSet());
        Map<UUID, User> users = loadUsers(artistIds);
        Map<UUID, UserProfile> profiles = loadProfiles(artistIds);

        return deduped.values().stream()
            .filter(m -> !relationshipAccessLookup.isBlockedEitherWay(viewerId, m.getTargetUserId()))
            .map(m -> {
                User artist = users.get(m.getArtistUserId());
                UserProfile artistProfile = profiles.get(m.getArtistUserId());
                String displayName = artistProfile != null
                    ? artistProfile.getDisplayName()
                    : (artist != null ? artist.getFullName() : "Doodle Friend");
                String username = artist != null ? artist.getUsername() : "doodler";
                return new ActiveAvatarMakeoverSummary(
                    m.getTargetUserId(),
                    m.getId(),
                    m.getArtistUserId(),
                    displayName,
                    username,
                    m.getStrokesJson(),
                    m.getExpiresAt()
                );
            })
            .toList();
    }

    @Transactional
    public MyAvatarMakeoversResponse activateMakeover(UUID userId, UUID makeoverId) {
        AvatarMakeover target = makeoverRepository.findById(makeoverId)
            .orElseThrow(() -> new NotFoundException("Avatar makeover not found"));
        if (!target.getTargetUserId().equals(userId)) {
            throw new ForbiddenException("Cannot activate another user's avatar makeover");
        }
        if (target.getStatus() == AvatarMakeoverStatus.DISMISSED || target.getStatus() == AvatarMakeoverStatus.EXPIRED) {
            throw new BadRequestException("This makeover is no longer available");
        }

        Instant now = Instant.now();
        List<AvatarMakeover> currentActive = makeoverRepository.findCurrentActiveForUser(userId, now);
        for (AvatarMakeover active : currentActive) {
            if (!active.getId().equals(makeoverId)) {
                active.setStatus(AvatarMakeoverStatus.DISMISSED);
                makeoverRepository.save(active);
            }
        }

        target.setStatus(AvatarMakeoverStatus.ACTIVE);
        target.setExpiresAt(now.plus(ACTIVE_DURATION_HOURS, ChronoUnit.HOURS));
        makeoverRepository.save(target);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new ProfileUpdatedEvent(userId, "AVATAR_MAKEOVER"));
        }

        return getMyMakeovers(userId);
    }

    @Transactional
    public MyAvatarMakeoversResponse dismissMakeover(UUID userId, UUID makeoverId) {
        AvatarMakeover target = makeoverRepository.findById(makeoverId)
            .orElseThrow(() -> new NotFoundException("Avatar makeover not found"));
        if (!target.getTargetUserId().equals(userId)) {
            throw new ForbiddenException("Cannot dismiss another user's avatar makeover");
        }
        target.setStatus(AvatarMakeoverStatus.DISMISSED);
        makeoverRepository.save(target);
        return getMyMakeovers(userId);
    }

    @Transactional
    public MyAvatarMakeoversResponse clearActiveMakeover(UUID userId) {
        Instant now = Instant.now();
        List<AvatarMakeover> currentActive = makeoverRepository.findCurrentActiveForUser(userId, now);
        for (AvatarMakeover active : currentActive) {
            active.setStatus(AvatarMakeoverStatus.DISMISSED);
            makeoverRepository.save(active);
        }
        if (eventPublisher != null && !currentActive.isEmpty()) {
            eventPublisher.publishEvent(new ProfileUpdatedEvent(userId, "AVATAR_MAKEOVER"));
        }
        return getMyMakeovers(userId);
    }

    @Scheduled(fixedDelay = 300_000)
    @Transactional
    public void cleanupExpiredMakeovers() {
        makeoverRepository.expireElapsedMakeovers(Instant.now());
    }

    private boolean canDoodleTargetAvatar(UUID artistId, UUID targetUserId) {
        if (relationshipAccessLookup.areFriends(artistId, targetUserId)) {
            return true;
        }
        return mysterySketchRepository != null
            && mysterySketchRepository.existsRevealedBetween(artistId, targetUserId);
    }

    private String validateAndNormalizeStrokesJson(String raw) {
        String trimmed = raw != null ? raw.trim() : "";
        if (trimmed.isEmpty() || trimmed.length() > MAX_STROKE_JSON_BYTES || !trimmed.startsWith("{")) {
            throw new BadRequestException("Invalid avatar drawing payload");
        }
        try {
            JsonNode root = objectMapper.readTree(trimmed);
            JsonNode strokes = root.path("strokes");
            if (!strokes.isArray() || strokes.isEmpty() || strokes.size() > 160) {
                throw new BadRequestException("Draw at least one stroke before sending");
            }
            return objectMapper.writeValueAsString(root);
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BadRequestException("Invalid avatar drawing payload");
        }
    }

    private User findActiveUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));
    }

    private Map<UUID, User> loadUsers(Iterable<UUID> ids) {
        List<UUID> distinct = new java.util.ArrayList<>();
        ids.forEach(id -> {
            if (id != null && !distinct.contains(id)) distinct.add(id);
        });
        if (distinct.isEmpty()) return Map.of();
        return userRepository.findAllById(distinct).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private Map<UUID, UserProfile> loadProfiles(Iterable<UUID> ids) {
        List<UUID> distinct = new java.util.ArrayList<>();
        ids.forEach(id -> {
            if (id != null && !distinct.contains(id)) distinct.add(id);
        });
        if (distinct.isEmpty()) return Map.of();
        return profileRepository.findAllById(distinct).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
    }

    private AvatarMakeoverView toView(
        AvatarMakeover m,
        Map<UUID, User> users,
        Map<UUID, UserProfile> profiles
    ) {
        User artist = users.get(m.getArtistUserId());
        UserProfile profile = profiles.get(m.getArtistUserId());
        String displayName = profile != null
            ? profile.getDisplayName()
            : (artist != null ? artist.getFullName() : "Doodle Friend");
        String username = artist != null ? artist.getUsername() : "doodler";
        String avatarUrl = profile != null ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey()) : null;
        String gender = profile != null ? profile.getGender() : null;
        return new AvatarMakeoverView(
            m.getId(),
            m.getTargetUserId(),
            m.getArtistUserId(),
            displayName,
            username,
            avatarUrl,
            gender,
            m.getStrokesJson(),
            m.getStatus(),
            m.getExpiresAt(),
            m.getCreatedAt()
        );
    }
}
