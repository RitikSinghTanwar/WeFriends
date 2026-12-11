package com.nearmefriends.api.pins;

import com.nearmefriends.api.chat.Conversation;
import com.nearmefriends.api.chat.ConversationMember;
import com.nearmefriends.api.chat.ConversationMemberId;
import com.nearmefriends.api.chat.ConversationMemberRepository;
import com.nearmefriends.api.chat.ConversationRepository;
import com.nearmefriends.api.chat.ConversationRequestStatus;
import com.nearmefriends.api.chat.ConversationType;
import com.nearmefriends.api.chat.GroupManageMode;
import com.nearmefriends.api.chat.GroupMemberRole;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.location.LocationDeadZoneRepository;
import com.nearmefriends.api.location.LocationPrivacyHelper;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.pins.ActivityPinDtos.ActivityPinView;
import com.nearmefriends.api.pins.ActivityPinDtos.CreateActivityPinRequest;
import com.nearmefriends.api.pins.ActivityPinDtos.JoinActivityPinResponse;
import com.nearmefriends.api.pins.ActivityPinDtos.UpdateActivityPinRequest;
import com.nearmefriends.api.pins.ActivityPinRepository.RawActivityPin;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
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
public class ActivityPinService {

    private static final double DEFAULT_INDIA_LAT = 20.5937;
    private static final double DEFAULT_INDIA_LON = 78.9629;
    private static final int MAX_ACTIVE_PINS_PER_USER = 2;

    private final ActivityPinRepository pinRepository;
    private final UserLocationRepository locationRepository;
    private final LocationDeadZoneRepository deadZoneRepository;
    private final ConversationRepository conversationRepository;
    private final ConversationMemberRepository memberRepository;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final MediaStorageService mediaStorageService;
    private final UserRepository userRepository;

    @Autowired
    public ActivityPinService(
        ActivityPinRepository pinRepository,
        UserLocationRepository locationRepository,
        @Autowired(required = false) LocationDeadZoneRepository deadZoneRepository,
        ConversationRepository conversationRepository,
        ConversationMemberRepository memberRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        UserRepository userRepository
    ) {
        this.pinRepository = pinRepository;
        this.locationRepository = locationRepository;
        this.deadZoneRepository = deadZoneRepository;
        this.conversationRepository = conversationRepository;
        this.memberRepository = memberRepository;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.mediaStorageService = mediaStorageService;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<ActivityPinView> listNearbyPins(UUID viewerId, int radiusKm) {
        Instant now = Instant.now();
        boolean globalScope = radiusKm <= 0;
        var viewerLocation = locationRepository.findActiveLocation(viewerId, now);
        double viewerLat = viewerLocation.map(UserLocationRepository.ActiveUserLocation::latitude).orElse(DEFAULT_INDIA_LAT);
        double viewerLon = viewerLocation.map(UserLocationRepository.ActiveUserLocation::longitude).orElse(DEFAULT_INDIA_LON);

        boolean effectiveGlobal = globalScope || viewerLocation.isEmpty();
        double radiusMeters = effectiveGlobal ? 0.0 : Math.max(1, Math.min(50, radiusKm)) * 1000.0;

        List<RawActivityPin> raw = pinRepository.findActiveNearby(
            viewerId,
            viewerLat,
            viewerLon,
            radiusMeters,
            effectiveGlobal,
            now,
            60
        );
        return raw.stream()
            .filter(p -> !relationshipAccessLookup.isBlockedEitherWay(viewerId, p.creatorId()))
            .map(p -> toPinView(viewerId, p, viewerLocation.isPresent(), now))
            .toList();
    }

    @Transactional
    public ActivityPinView createPin(UUID actorId, CreateActivityPinRequest request) {
        Instant now = Instant.now();
        if (deadZoneRepository != null) {
            var matchedZone = deadZoneRepository.findMatchingEnabledZoneLabel(
                actorId,
                request.latitude(),
                request.longitude()
            );
            if (matchedZone.isPresent()) {
                throw new ForbiddenException(
                    "You are inside your Privacy Dead Zone (" + matchedZone.get() + "). Move outside or disable that zone before dropping a pin."
                );
            }
        }

        if (pinRepository.countActiveByCreator(actorId, now) >= MAX_ACTIVE_PINS_PER_USER) {
            throw new BadRequestException("You can have at most 2 active pins at once");
        }

        String title = request.title().trim();
        String rawCategory = request.category() != null ? request.category().trim() : "";
        String category = rawCategory.isEmpty()
            ? "HANGOUT"
            : (rawCategory.length() > 32 ? rawCategory.substring(0, 32) : rawCategory);
        int durationMinutes = request.durationMinutes() != null
            ? Math.max(120, Math.min(240, request.durationMinutes()))
            : 180;
        int maxParticipants = request.maxParticipants() != null
            ? Math.max(2, Math.min(20, request.maxParticipants()))
            : 6;
        String areaLabel = request.areaLabel() != null && !request.areaLabel().isBlank()
            ? request.areaLabel().trim()
            : null;
        Instant expiresAt = now.plus(durationMinutes, ChronoUnit.MINUTES);

        User creator = userRepository.findById(actorId)
            .orElseThrow(() -> new NotFoundException("User not found"));

        // Auto-create a lightweight group thread for everyone who taps "I'm in"
        Conversation conv = new Conversation();
        conv.setType(ConversationType.GROUP);
        conv.setDirectPairKey("pin:" + UUID.randomUUID());
        conv.setTitle(title.length() > 96 ? title.substring(0, 96) : title);
        conv.setCreatedByUserId(actorId);
        conv.setManageMode(GroupManageMode.ANYONE);
        conv.setRequestStatus(ConversationRequestStatus.ACCEPTED);
        Conversation savedConv = conversationRepository.saveAndFlush(conv);

        ConversationMember adminMember = new ConversationMember();
        adminMember.setId(new ConversationMemberId(savedConv.getId(), actorId));
        adminMember.setRole(GroupMemberRole.ADMIN);
        memberRepository.saveAndFlush(adminMember);

        UUID pinId = pinRepository.insertPin(
            actorId,
            savedConv.getId(),
            title,
            category,
            request.latitude(),
            request.longitude(),
            areaLabel,
            maxParticipants,
            expiresAt
        );

        RawActivityPin created = pinRepository.findActiveById(pinId, actorId, request.latitude(), request.longitude(), now)
            .orElseThrow(() -> new IllegalStateException("Created pin could not be loaded"));

        // Named destination pins (e.g., meetup at a cafe/park) use exact public spot coordinates
        // while bare GPS pins without a named destination keep fuzzy privacy rounding.
        boolean hasNamedSpot = created.areaLabel() != null && !created.areaLabel().isBlank();
        var pinCoords = hasNamedSpot
            ? new LocationPrivacyHelper.SafeCoordinates(round4(created.exactLatitude()), round4(created.exactLongitude()))
            : LocationPrivacyHelper.privacySafePoint(created.id(), created.exactLatitude(), created.exactLongitude(), now);

        return new ActivityPinView(
            created.id(),
            created.creatorId(),
            created.creatorDisplayName() != null ? created.creatorDisplayName() : creator.getFullName(),
            mediaStorageService.resolveMediaUrl(created.creatorAvatarKey()),
            created.creatorGender(),
            created.conversationId(),
            created.title(),
            created.category(),
            pinCoords.latitude(),
            pinCoords.longitude(),
            created.areaLabel(),
            hasNamedSpot ? "Spot pin" : "Right here",
            created.participantCount(),
            created.maxParticipants(),
            true,
            true,
            created.expiresAt(),
            created.createdAt()
        );
    }

    @Transactional
    public JoinActivityPinResponse joinPin(UUID actorId, UUID pinId) {
        Instant now = Instant.now();
        RawActivityPin pin = pinRepository.findActiveById(pinId, actorId, DEFAULT_INDIA_LAT, DEFAULT_INDIA_LON, now)
            .orElseThrow(() -> new NotFoundException("This activity pin has expired or no longer exists"));

        if (relationshipAccessLookup.isBlockedEitherWay(actorId, pin.creatorId())) {
            throw new ForbiddenException("Cannot join this activity pin");
        }

        if (!pin.joinedByViewer() && pin.participantCount() >= pin.maxParticipants()) {
            throw new BadRequestException("This activity pin is already full");
        }

        pinRepository.addJoin(pinId, actorId);

        if (pin.conversationId() != null) {
            ConversationMemberId memberId = new ConversationMemberId(pin.conversationId(), actorId);
            if (!memberRepository.existsById(memberId)) {
                ConversationMember member = new ConversationMember();
                member.setId(memberId);
                member.setRole(actorId.equals(pin.creatorId()) ? GroupMemberRole.ADMIN : GroupMemberRole.MEMBER);
                memberRepository.save(member);
            }
        }

        int updatedCount = pinRepository.countJoins(pinId);
        return new JoinActivityPinResponse(pinId, pin.conversationId(), updatedCount, true);
    }

    @Transactional
    public ActivityPinView updatePin(UUID actorId, UUID pinId, UpdateActivityPinRequest request) {
        Instant now = Instant.now();
        RawActivityPin existing = pinRepository.findActiveById(pinId, actorId, DEFAULT_INDIA_LAT, DEFAULT_INDIA_LON, now)
            .orElseThrow(() -> new NotFoundException("Activity pin not found or expired"));

        if (!actorId.equals(existing.creatorId())) {
            throw new ForbiddenException("Only the creator can edit this activity pin");
        }

        double targetLat = request.latitude() != null ? request.latitude() : existing.exactLatitude();
        double targetLon = request.longitude() != null ? request.longitude() : existing.exactLongitude();

        if (deadZoneRepository != null) {
            var matchedZone = deadZoneRepository.findMatchingEnabledZoneLabel(actorId, targetLat, targetLon);
            if (matchedZone.isPresent()) {
                throw new ForbiddenException(
                    "Target spot is inside your Privacy Dead Zone (" + matchedZone.get() + ")."
                );
            }
        }

        String title = request.title().trim();
        String rawCategory = request.category() != null ? request.category().trim() : "";
        String category = rawCategory.isEmpty()
            ? existing.category()
            : (rawCategory.length() > 32 ? rawCategory.substring(0, 32) : rawCategory);
        int requestedMax = request.maxParticipants() != null
            ? Math.max(2, Math.min(20, request.maxParticipants()))
            : existing.maxParticipants();
        int maxParticipants = Math.max(existing.participantCount(), requestedMax);
        String areaLabel = request.areaLabel() != null && !request.areaLabel().isBlank()
            ? request.areaLabel().trim()
            : null;
        Instant expiresAt = request.durationMinutes() != null
            ? existing.createdAt().plus(Math.max(120, Math.min(240, request.durationMinutes())), ChronoUnit.MINUTES)
            : existing.expiresAt();
        if (!expiresAt.isAfter(now.plus(5, ChronoUnit.MINUTES))) {
            expiresAt = now.plus(
                request.durationMinutes() != null ? Math.max(120, Math.min(240, request.durationMinutes())) : 120,
                ChronoUnit.MINUTES
            );
        }

        int updatedRows = pinRepository.updatePin(
            pinId,
            actorId,
            title,
            category,
            targetLat,
            targetLon,
            areaLabel,
            maxParticipants,
            expiresAt,
            now
        );
        if (updatedRows == 0) {
            throw new NotFoundException("Activity pin not found or expired");
        }

        if (existing.conversationId() != null) {
            conversationRepository.findById(existing.conversationId()).ifPresent(conv -> {
                conv.setTitle(title.length() > 96 ? title.substring(0, 96) : title);
                conversationRepository.save(conv);
            });
        }

        RawActivityPin reloaded = pinRepository.findActiveById(pinId, actorId, targetLat, targetLon, now)
            .orElse(existing);
        return toPinView(actorId, reloaded, true, now);
    }

    @Transactional
    public void deletePin(UUID actorId, UUID pinId) {
        UUID convId = pinRepository.findConversationIdByIdAndCreator(pinId, actorId).orElse(null);
        if (pinRepository.deleteByIdAndCreator(pinId, actorId) == 0) {
            throw new NotFoundException("Activity pin not found");
        }
        if (convId != null) {
            pinRepository.deletePinConversation(convId);
        }
    }

    @Scheduled(fixedDelay = 60_000L)
    @Transactional
    public void purgeExpiredPins() {
        Instant now = Instant.now();
        List<UUID> expiredConvIds = pinRepository.findExpiredConversationIds(now);
        pinRepository.deleteExpired(now);
        for (UUID convId : expiredConvIds) {
            pinRepository.deletePinConversation(convId);
        }
        pinRepository.deleteOrphanPinConversations();
    }

    private ActivityPinView toPinView(UUID viewerId, RawActivityPin raw, boolean viewerHasLocation, Instant now) {
        boolean hasNamedSpot = raw.areaLabel() != null && !raw.areaLabel().isBlank();
        var safePoint = hasNamedSpot
            ? new LocationPrivacyHelper.SafeCoordinates(round4(raw.exactLatitude()), round4(raw.exactLongitude()))
            : LocationPrivacyHelper.privacySafePoint(
                raw.id(),
                raw.exactLatitude(),
                raw.exactLongitude(),
                now
            );
        String distanceLabel = viewerHasLocation
            ? LocationPrivacyHelper.formatApproximateDistance(
                LocationPrivacyHelper.coarsenDistanceMeters(raw.exactDistanceMeters())
            )
            : (hasNamedSpot ? "Spot pin" : "Nearby");

        return new ActivityPinView(
            raw.id(),
            raw.creatorId(),
            raw.creatorDisplayName(),
            mediaStorageService.resolveMediaUrl(raw.creatorAvatarKey()),
            raw.creatorGender(),
            raw.conversationId(),
            raw.title(),
            raw.category(),
            safePoint.latitude(),
            safePoint.longitude(),
            raw.areaLabel(),
            distanceLabel,
            raw.participantCount(),
            raw.maxParticipants(),
            raw.joinedByViewer(),
            viewerId.equals(raw.creatorId()),
            raw.expiresAt(),
            raw.createdAt()
        );
    }

    private static double round4(double value) {
        return Math.round(value * 10_000.0) / 10_000.0;
    }
}
