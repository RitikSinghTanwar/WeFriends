package com.nearmefriends.api.sketchmatch;

import com.nearmefriends.api.chat.ChatService;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.TransactionAfterCommit;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.location.LocationDeadZoneRepository;
import com.nearmefriends.api.location.LocationPrivacyHelper;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.location.UserLocationRepository.ActiveUserLocation;
import com.nearmefriends.api.notification.NotificationService;
import com.nearmefriends.api.notification.NotificationType;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.MysterySketchView;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.RevealedPartnerSummary;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

@Service
@Profile("!dev-no-db")
public class MysterySketchService {

    private static final int DEFAULT_WIDTH = 360;
    private static final int DEFAULT_HEIGHT = 240;
    private static final int MAX_STROKES = 140;
    private static final int MAX_PAYLOAD_BYTES = 65536;
    private static final long DRAWING_DURATION_SECONDS = 35;
    private static final long WAITING_TTL_MINUTES = 5;
    private static final long SESSION_TTL_MINUTES = 12;

    private static final List<String> PROMPTS = List.of(
        "Draw your ideal lazy Sunday morning",
        "Sketch your current mood as weather",
        "Draw a cozy late-night snack run",
        "Sketch your dream hangout spot",
        "Draw a tiny pet wearing sunglasses",
        "Sketch what's outside your window right now",
        "Draw a green flag on a first hangout",
        "Sketch your favorite weekend vibe",
        "Draw a chai cup & something random beside it",
        "Sketch a goofy self-portrait in 5 seconds"
    );

    private final MysterySketchRepository sketchRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final UserLocationRepository locationRepository;
    private final LocationDeadZoneRepository deadZoneRepository;
    private final InterestService interestService;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final MediaStorageService mediaStorageService;
    private final ChatService chatService;
    private final NotificationService notificationService;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    @Autowired
    public MysterySketchService(
        MysterySketchRepository sketchRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        UserLocationRepository locationRepository,
        @Autowired(required = false) LocationDeadZoneRepository deadZoneRepository,
        InterestService interestService,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        ChatService chatService,
        NotificationService notificationService,
        SimpMessagingTemplate messagingTemplate
    ) {
        this.sketchRepository = sketchRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.locationRepository = locationRepository;
        this.deadZoneRepository = deadZoneRepository;
        this.interestService = interestService;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.mediaStorageService = mediaStorageService;
        this.chatService = chatService;
        this.notificationService = notificationService;
        this.messagingTemplate = messagingTemplate;
        this.objectMapper = new ObjectMapper();
    }

    @Transactional
    public MysterySketchView getCurrentSession(UUID actorId) {
        Instant now = Instant.now();
        syncLifecycle(now);
        List<MysterySketchSession> active = sketchRepository.findActiveForUser(actorId, now);
        if (active.isEmpty()) {
            return null;
        }
        return toViewForViewer(active.get(0), actorId, now);
    }

    @Transactional
    public MysterySketchView getSession(UUID actorId, UUID sessionId) {
        Instant now = Instant.now();
        syncLifecycle(now);
        MysterySketchSession session = requireParticipant(actorId, sessionId);
        return toViewForViewer(session, actorId, now);
    }

    @Transactional
    public MysterySketchView joinOrStartSession(UUID actorId, Integer rawRadiusKm) {
        Instant now = Instant.now();
        syncLifecycle(now);
        findActiveUserOrThrow(actorId);

        int radiusKm = rawRadiusKm == null ? 25 : (rawRadiusKm <= 0 ? 0 : Math.min(50, Math.max(1, rawRadiusKm)));

        List<MysterySketchSession> existingActive = sketchRepository.findActiveForUser(actorId, now);
        if (!existingActive.isEmpty()) {
            return toViewForViewer(existingActive.get(0), actorId, now);
        }

        Optional<ActiveUserLocation> actorLoc = locationRepository.findActiveLocation(actorId, now);
        enforceNotInDeadZone(actorId, actorLoc);

        List<MysterySketchSession> waitingCandidates = sketchRepository.findOpenWaitingSessions(actorId, now);
        for (MysterySketchSession candidate : waitingCandidates) {
            UUID hostId = candidate.getPlayerAId();
            if (isEligiblePair(actorId, hostId, radiusKm, candidate.getRadiusKm(), actorLoc, now)) {
                candidate.setPlayerBId(actorId);
                candidate.setStatus(MysterySketchStatus.DRAWING);
                candidate.setDrawingEndsAt(now.plusSeconds(DRAWING_DURATION_SECONDS));
                candidate.setExpiresAt(now.plus(SESSION_TTL_MINUTES, ChronoUnit.MINUTES));
                MysterySketchSession saved = sketchRepository.saveAndFlush(candidate);

                pushSessionToParticipant(saved, hostId, now);
                pushSessionToParticipant(saved, actorId, now);
                return toViewForViewer(saved, actorId, now);
            }
        }

        MysterySketchSession created = new MysterySketchSession();
        created.setPlayerAId(actorId);
        created.setPrompt(PROMPTS.get(ThreadLocalRandom.current().nextInt(PROMPTS.size())));
        created.setStatus(MysterySketchStatus.WAITING);
        created.setRadiusKm(radiusKm);
        created.setExpiresAt(now.plus(WAITING_TTL_MINUTES, ChronoUnit.MINUTES));
        MysterySketchSession saved = sketchRepository.saveAndFlush(created);
        return toViewForViewer(saved, actorId, now);
    }

    @Transactional
    public MysterySketchView appendStroke(UUID actorId, UUID sessionId, String strokeJson) {
        Instant now = Instant.now();
        MysterySketchSession session = requireParticipant(actorId, sessionId);

        if (session.getStatus() == MysterySketchStatus.DRAWING
            && session.getDrawingEndsAt() != null
            && now.isAfter(session.getDrawingEndsAt().plusSeconds(2))) {
            session.setStatus(MysterySketchStatus.VOTING);
            MysterySketchSession savedVoting = sketchRepository.save(session);
            pushSessionToBoth(savedVoting, now);
            return toViewForViewer(savedVoting, actorId, now);
        }

        if (session.getStatus() != MysterySketchStatus.WAITING && session.getStatus() != MysterySketchStatus.DRAWING) {
            throw new BadRequestException("Drawing round has already ended");
        }

        String updatedPayload = appendSingleStroke(session.getStrokesJson(), strokeJson);
        session.setStrokesJson(updatedPayload);
        MysterySketchSession saved = sketchRepository.save(session);

        UUID partnerId = partnerIdFor(saved, actorId);
        if (partnerId != null) {
            pushSessionToParticipant(saved, partnerId, now);
        }
        return toViewForViewer(saved, actorId, now);
    }

    @Transactional
    public MysterySketchView completeDrawing(UUID actorId, UUID sessionId) {
        Instant now = Instant.now();
        MysterySketchSession session = requireParticipant(actorId, sessionId);
        if (session.getStatus() == MysterySketchStatus.WAITING) {
            throw new BadRequestException("Waiting for a partner before voting");
        }
        if (session.getStatus() == MysterySketchStatus.DRAWING) {
            session.setStatus(MysterySketchStatus.VOTING);
            session = sketchRepository.save(session);
            pushSessionToBoth(session, now);
        }
        return toViewForViewer(session, actorId, now);
    }

    @Transactional
    public MysterySketchView voteReveal(UUID actorId, UUID sessionId, boolean reveal) {
        Instant now = Instant.now();
        MysterySketchSession session = requireParticipant(actorId, sessionId);
        if (session.getStatus() == MysterySketchStatus.WAITING) {
            throw new BadRequestException("Cannot vote before a partner joins");
        }
        if (session.getStatus() == MysterySketchStatus.DRAWING) {
            session.setStatus(MysterySketchStatus.VOTING);
        }
        if (session.getStatus() == MysterySketchStatus.PASSED || session.getStatus() == MysterySketchStatus.EXPIRED) {
            return toViewForViewer(session, actorId, now);
        }
        if (session.getStatus() == MysterySketchStatus.REVEALED) {
            return toViewForViewer(session, actorId, now);
        }

        boolean isPlayerA = actorId.equals(session.getPlayerAId());
        if (isPlayerA) {
            session.setPlayerAReveal(reveal);
        } else {
            session.setPlayerBReveal(reveal);
        }

        if (!reveal) {
            session.setStatus(MysterySketchStatus.PASSED);
            MysterySketchSession saved = sketchRepository.save(session);
            UUID partnerId = partnerIdFor(saved, actorId);
            if (partnerId != null) {
                pushSessionToParticipant(saved, partnerId, now);
            }
            return toViewForViewer(saved, actorId, now);
        }

        boolean bothRevealed = Boolean.TRUE.equals(session.getPlayerAReveal())
            && Boolean.TRUE.equals(session.getPlayerBReveal())
            && session.getPlayerBId() != null;

        if (bothRevealed) {
            UUID conversationId = chatService.unlockDirectChatFromSketchMatch(
                session.getPlayerAId(),
                session.getPlayerBId(),
                session.getStrokesJson(),
                session.getPrompt()
            );
            session.setConversationId(conversationId);
            session.setStatus(MysterySketchStatus.REVEALED);
            session.setExpiresAt(now.plus(SESSION_TTL_MINUTES, ChronoUnit.MINUTES));
            MysterySketchSession saved = sketchRepository.save(session);

            UUID partnerId = partnerIdFor(saved, actorId);
            if (partnerId != null) {
                UserProfile actorProfile = profileRepository.findById(actorId).orElse(null);
                String actorName = actorProfile != null ? actorProfile.getDisplayName() : "Your sketch partner";
                notificationService.createAndDeliver(
                    partnerId,
                    actorId,
                    NotificationType.MYSTERY_SKETCH_REVEAL,
                    "CONVERSATION",
                    conversationId,
                    "Mystery Sketch Match!",
                    actorName + " also tapped Reveal & Chat! Your chat is unlocked."
                );
            }

            pushSessionToBoth(saved, now);
            return toViewForViewer(saved, actorId, now);
        }

        MysterySketchSession saved = sketchRepository.save(session);
        UUID partnerId = partnerIdFor(saved, actorId);
        if (partnerId != null) {
            pushSessionToParticipant(saved, partnerId, now);
        }
        return toViewForViewer(saved, actorId, now);
    }

    @Transactional
    public void leaveOrCancelSession(UUID actorId, UUID sessionId) {
        Instant now = Instant.now();
        MysterySketchSession session = requireParticipant(actorId, sessionId);
        if (session.getStatus() == MysterySketchStatus.WAITING) {
            session.setStatus(MysterySketchStatus.EXPIRED);
            sketchRepository.save(session);
            return;
        }
        if (session.getStatus() == MysterySketchStatus.DRAWING || session.getStatus() == MysterySketchStatus.VOTING) {
            session.setStatus(MysterySketchStatus.PASSED);
            MysterySketchSession saved = sketchRepository.save(session);
            UUID partnerId = partnerIdFor(saved, actorId);
            if (partnerId != null) {
                pushSessionToParticipant(saved, partnerId, now);
            }
        }
    }

    @Scheduled(fixedDelay = 60_000)
    @Transactional
    public void scheduledCleanup() {
        syncLifecycle(Instant.now());
    }

    private void syncLifecycle(Instant now) {
        sketchRepository.advanceElapsedDrawingsToVoting(now);
        sketchRepository.expireElapsedSessions(now);
    }

    private boolean isEligiblePair(
        UUID joinerId,
        UUID hostId,
        int joinerRadiusKm,
        int hostRadiusKm,
        Optional<ActiveUserLocation> joinerLoc,
        Instant now
    ) {
        if (joinerId.equals(hostId)) return false;
        User hostUser = userRepository.findById(hostId).orElse(null);
        if (hostUser == null || hostUser.getStatus() != UserStatus.ACTIVE) return false;
        if (relationshipAccessLookup.isBlockedEitherWay(joinerId, hostId)) return false;
        // Match new people only (never pair existing friends blindly in Mystery Draw)
        if (relationshipAccessLookup.areFriends(joinerId, hostId)) return false;

        PrivacySettings hostPrivacy = privacyRepository.findById(hostId).orElse(null);
        if (hostPrivacy != null) {
            if (!hostPrivacy.isDiscoverable() || hostPrivacy.getProfileVisibility() == ProfileVisibility.PRIVATE) {
                return false;
            }
        }

        Optional<ActiveUserLocation> hostLoc = locationRepository.findActiveLocation(hostId, now);
        if (hostLoc.isPresent() && isInsideDeadZone(hostId, hostLoc.get())) {
            return false;
        }

        int effectiveLimitKm = computeEffectiveRadiusKm(joinerRadiusKm, hostRadiusKm);
        if (effectiveLimitKm <= 0) {
            return true;
        }
        if (joinerLoc.isEmpty() || hostLoc.isEmpty()) {
            // If either hasn't shared GPS yet, allow pairing only when both allow broader/global match
            return joinerRadiusKm <= 0 && hostRadiusKm <= 0;
        }
        double distMeters = haversineMeters(
            joinerLoc.get().latitude(),
            joinerLoc.get().longitude(),
            hostLoc.get().latitude(),
            hostLoc.get().longitude()
        );
        return distMeters <= effectiveLimitKm * 1000.0;
    }

    private int computeEffectiveRadiusKm(int radiusA, int radiusB) {
        if (radiusA <= 0 && radiusB <= 0) return 0;
        if (radiusA <= 0) return radiusB;
        if (radiusB <= 0) return radiusA;
        return Math.min(radiusA, radiusB);
    }

    private void enforceNotInDeadZone(UUID userId, Optional<ActiveUserLocation> loc) {
        if (loc.isEmpty() || deadZoneRepository == null) return;
        var zone = deadZoneRepository.findMatchingEnabledZoneLabel(
            userId,
            loc.get().latitude(),
            loc.get().longitude()
        );
        if (zone.isPresent()) {
            throw new ForbiddenException(
                "You are inside your Privacy Dead Zone (" + zone.get() + "). Move outside or disable that zone to match nearby."
            );
        }
    }

    private boolean isInsideDeadZone(UUID userId, ActiveUserLocation loc) {
        if (deadZoneRepository == null) return false;
        return deadZoneRepository.findMatchingEnabledZoneLabel(userId, loc.latitude(), loc.longitude()).isPresent();
    }

    private String appendSingleStroke(String currentJson, String rawStrokeJson) {
        String trimmedStroke = rawStrokeJson != null ? rawStrokeJson.trim() : "";
        if (trimmedStroke.isEmpty() || !trimmedStroke.startsWith("{")) {
            throw new BadRequestException("Invalid stroke format");
        }
        try {
            JsonNode rootNode = objectMapper.readTree(
                currentJson != null && !currentJson.isBlank()
                    ? currentJson
                    : "{\"width\":" + DEFAULT_WIDTH + ",\"height\":" + DEFAULT_HEIGHT + ",\"strokes\":[]}"
            );
            ObjectNode root = rootNode instanceof ObjectNode obj ? obj : objectMapper.createObjectNode();
            if (!root.has("width")) root.put("width", DEFAULT_WIDTH);
            if (!root.has("height")) root.put("height", DEFAULT_HEIGHT);
            ArrayNode strokes = root.path("strokes").isArray()
                ? (ArrayNode) root.path("strokes")
                : objectMapper.createArrayNode();
            root.set("strokes", strokes);

            if (strokes.size() >= MAX_STROKES) {
                throw new BadRequestException("Canvas stroke limit reached for this round");
            }

            JsonNode strokeNode = objectMapper.readTree(trimmedStroke);
            if (!strokeNode.has("color") || !strokeNode.has("size") || !strokeNode.path("points").isArray()) {
                throw new BadRequestException("Stroke must contain color, size, and points");
            }
            if (strokeNode.path("points").size() < 2) {
                throw new BadRequestException("Stroke must have at least one point");
            }

            strokes.add(strokeNode);
            String serialized = objectMapper.writeValueAsString(root);
            if (serialized.length() > MAX_PAYLOAD_BYTES) {
                throw new BadRequestException("Drawing size limit reached");
            }
            return serialized;
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BadRequestException("Invalid drawing stroke");
        }
    }

    private void pushSessionToBoth(MysterySketchSession session, Instant now) {
        pushSessionToParticipant(session, session.getPlayerAId(), now);
        if (session.getPlayerBId() != null) {
            pushSessionToParticipant(session, session.getPlayerBId(), now);
        }
    }

    private void pushSessionToParticipant(MysterySketchSession session, UUID recipientId, Instant now) {
        MysterySketchView view = toViewForViewer(session, recipientId, now);
        TransactionAfterCommit.run(() ->
            messagingTemplate.convertAndSendToUser(
                recipientId.toString(),
                "/queue/sketch-match",
                view
            )
        );
    }

    private MysterySketchView toViewForViewer(MysterySketchSession s, UUID viewerId, Instant now) {
        boolean isPlayerA = viewerId.equals(s.getPlayerAId());
        String myRole = isPlayerA ? "A" : "B";
        Boolean myVote = isPlayerA ? s.getPlayerAReveal() : s.getPlayerBReveal();
        Boolean partnerVote = isPlayerA ? s.getPlayerBReveal() : s.getPlayerAReveal();
        UUID partnerId = partnerIdFor(s, viewerId);

        RevealedPartnerSummary partnerProfile = null;
        if (s.getStatus() == MysterySketchStatus.REVEALED && partnerId != null) {
            partnerProfile = buildRevealedPartnerSummary(viewerId, partnerId, now);
        }

        return new MysterySketchView(
            s.getId(),
            s.getStatus(),
            s.getPrompt(),
            s.getStrokesJson(),
            myRole,
            s.getPlayerBId() != null,
            myVote,
            partnerVote,
            s.getStatus() == MysterySketchStatus.REVEALED ? s.getConversationId() : null,
            s.getRadiusKm(),
            s.getDrawingEndsAt(),
            s.getExpiresAt(),
            s.getCreatedAt(),
            partnerProfile
        );
    }

    private RevealedPartnerSummary buildRevealedPartnerSummary(UUID viewerId, UUID partnerId, Instant now) {
        User partnerUser = userRepository.findById(partnerId).orElse(null);
        UserProfile partnerProfile = profileRepository.findById(partnerId).orElse(null);
        String displayName = partnerProfile != null
            ? partnerProfile.getDisplayName()
            : (partnerUser != null ? partnerUser.getFullName() : "Doodle User");
        String username = partnerUser != null ? partnerUser.getUsername() : "doodle";
        Integer age = (partnerUser != null && partnerProfile != null && partnerProfile.isShowAge() && partnerUser.getDateOfBirth() != null)
            ? Period.between(partnerUser.getDateOfBirth(), LocalDate.now(ZoneOffset.UTC)).getYears()
            : null;
        String avatarUrl = partnerProfile != null ? mediaStorageService.resolveMediaUrl(partnerProfile.getAvatarKey()) : null;
        List<String> interests = interestService.getUserInterests(partnerId).stream()
            .map(InterestDto::name)
            .toList();

        String distanceLabel = "Nearby";
        Optional<ActiveUserLocation> viewerLoc = locationRepository.findActiveLocation(viewerId, now);
        Optional<ActiveUserLocation> partnerLoc = locationRepository.findActiveLocation(partnerId, now);
        if (viewerLoc.isPresent() && partnerLoc.isPresent()) {
            double dist = haversineMeters(
                viewerLoc.get().latitude(),
                viewerLoc.get().longitude(),
                partnerLoc.get().latitude(),
                partnerLoc.get().longitude()
            );
            int coarsened = LocationPrivacyHelper.coarsenDistanceMeters(dist);
            distanceLabel = LocationPrivacyHelper.formatApproximateDistance(coarsened);
        }

        boolean isFriend = relationshipAccessLookup.areFriends(viewerId, partnerId);

        return new RevealedPartnerSummary(
            partnerId,
            displayName,
            username,
            age,
            partnerProfile != null ? partnerProfile.getBio() : null,
            avatarUrl,
            partnerProfile != null ? partnerProfile.getGender() : null,
            partnerProfile != null ? partnerProfile.getAreaLabel() : null,
            partnerProfile != null ? partnerProfile.getCity() : null,
            distanceLabel,
            interests,
            isFriend
        );
    }

    private MysterySketchSession requireParticipant(UUID actorId, UUID sessionId) {
        MysterySketchSession session = sketchRepository.findById(sessionId)
            .orElseThrow(() -> new NotFoundException("Mystery sketch session not found"));
        boolean isMember = actorId.equals(session.getPlayerAId()) || actorId.equals(session.getPlayerBId());
        if (!isMember) {
            throw new ForbiddenException("You are not part of this sketch session");
        }
        return session;
    }

    private UUID partnerIdFor(MysterySketchSession session, UUID actorId) {
        if (actorId.equals(session.getPlayerAId())) {
            return session.getPlayerBId();
        }
        if (actorId.equals(session.getPlayerBId())) {
            return session.getPlayerAId();
        }
        return null;
    }

    private User findActiveUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));
    }

    private static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double earthRadiusM = 6_371_000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
            * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return earthRadiusM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
