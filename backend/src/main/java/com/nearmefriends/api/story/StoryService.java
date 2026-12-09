package com.nearmefriends.api.story;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.ReactionUtils;
import com.nearmefriends.api.common.ReactionUtils.RawReaction;
import com.nearmefriends.api.common.ReactionUtils.ReactionBadge;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.story.StoryDtos.CreateStoryRequest;
import com.nearmefriends.api.story.StoryDtos.StoryItemDto;
import com.nearmefriends.api.story.StoryDtos.StoryTrayDto;
import com.nearmefriends.api.story.StoryDtos.UploadedStoryMediaResponse;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("!dev-no-db")
public class StoryService {

    static final int STORY_TTL_HOURS = 24;
    static final int MAX_ACTIVE_STORIES_PER_USER = 10;
    private static final Pattern SAFE_KEY_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]+$");

    private final StoryRepository storyRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final MediaStorageService mediaStorageService;
    private final StoryReactionRepository storyReactionRepository;

    public StoryService(
        StoryRepository storyRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService
    ) {
        this(
            storyRepository,
            userRepository,
            profileRepository,
            privacyRepository,
            relationshipAccessLookup,
            mediaStorageService,
            null
        );
    }

    @Autowired
    public StoryService(
        StoryRepository storyRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        @Autowired(required = false) StoryReactionRepository storyReactionRepository
    ) {
        this.storyRepository = storyRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.mediaStorageService = mediaStorageService;
        this.storyReactionRepository = storyReactionRepository;
    }

    public UploadedStoryMediaResponse uploadStoryMedia(UUID userId, MultipartFile file) {
        findActiveUserOrThrow(userId);
        String key = mediaStorageService.storePostMedia(userId, file);
        return new UploadedStoryMediaResponse(key, mediaStorageService.resolveMediaUrl(key));
    }

    @Transactional
    public StoryItemDto createStory(UUID authorId, CreateStoryRequest request) {
        findActiveUserOrThrow(authorId);
        String trimmedCaption = trimToNull(request.caption());
        String cleanKey = validateStoryMediaKey(authorId, request.mediaKey());

        if (cleanKey == null && trimmedCaption == null) {
            throw new BadRequestException("Story must include an image or text");
        }

        Instant now = Instant.now();
        if (storyRepository.countByAuthorIdAndExpiresAtAfter(authorId, now) >= MAX_ACTIVE_STORIES_PER_USER) {
            throw new BadRequestException("Maximum 10 active stories allowed at once");
        }

        Story story = new Story();
        story.setAuthorId(authorId);
        story.setMediaKey(cleanKey);
        story.setCaption(trimmedCaption);
        story.setBackgroundColor(trimToNull(request.backgroundColor()));
        story.setCreatedAt(now);
        story.setExpiresAt(now.plus(STORY_TTL_HOURS, ChronoUnit.HOURS));

        Story saved = storyRepository.save(story);
        return toStoryItem(saved, authorId);
    }

    @Transactional(readOnly = true)
    public List<StoryTrayDto> listActiveStoryTrays(UUID viewerId) {
        findActiveUserOrThrow(viewerId);
        Instant now = Instant.now();
        List<Story> activeStories = storyRepository.findAllByExpiresAtAfterOrderByCreatedAtAsc(now);
        if (activeStories.isEmpty()) {
            return List.of();
        }

        List<UUID> authorIds = activeStories.stream()
            .map(Story::getAuthorId)
            .distinct()
            .toList();

        Set<UUID> friendIds = relationshipAccessLookup.listFriendIds(viewerId);
        Map<UUID, User> users = userRepository.findAllById(authorIds).stream()
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(authorIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, PrivacySettings> privacyMap = privacyRepository.findAllById(authorIds).stream()
            .filter(ps -> ps.getUserId() != null)
            .collect(Collectors.toMap(PrivacySettings::getUserId, Function.identity(), (a, b) -> a));
        Map<UUID, List<ReactionBadge>> reactionsByStory = loadReactionsByStoryIds(
            activeStories.stream().map(Story::getId).toList(),
            viewerId
        );

        Map<UUID, List<Story>> groupedByAuthor = new LinkedHashMap<>();
        for (Story story : activeStories) {
            UUID authorId = story.getAuthorId();
            if (!users.containsKey(authorId)) {
                continue;
            }
            if (!canViewerSeeAuthorStories(viewerId, authorId, friendIds, privacyMap.get(authorId))) {
                continue;
            }
            groupedByAuthor.computeIfAbsent(authorId, k -> new ArrayList<>()).add(story);
        }

        List<StoryTrayDto> trays = new ArrayList<>();
        for (Map.Entry<UUID, List<Story>> entry : groupedByAuthor.entrySet()) {
            UUID authorId = entry.getKey();
            List<Story> authorStories = entry.getValue();
            User user = users.get(authorId);
            UserProfile profile = profiles.get(authorId);

            String displayName = profile != null && profile.getDisplayName() != null
                ? profile.getDisplayName()
                : user.getFullName();
            String avatarUrl = profile != null
                ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey())
                : null;
            String gender = profile != null ? profile.getGender() : null;
            Instant latestCreated = authorStories.stream()
                .map(Story::getCreatedAt)
                .max(Comparator.naturalOrder())
                .orElse(now);

            List<StoryItemDto> items = authorStories.stream()
                .map(s -> toStoryItem(s, viewerId, reactionsByStory.getOrDefault(s.getId(), List.of())))
                .toList();

            trays.add(new StoryTrayDto(
                authorId,
                displayName,
                avatarUrl,
                gender,
                authorId.equals(viewerId),
                latestCreated,
                items
            ));
        }

        trays.sort(Comparator
            .comparing(StoryTrayDto::isMine).reversed()
            .thenComparing(StoryTrayDto::latestCreatedAt, Comparator.reverseOrder())
        );

        return trays;
    }

    @Transactional
    public StoryItemDto toggleStoryReaction(UUID actorId, UUID storyId, String rawEmoji) {
        findActiveUserOrThrow(actorId);
        String emoji = ReactionUtils.normalizeEmoji(rawEmoji);
        Story story = storyRepository.findById(storyId)
            .filter(s -> s.getExpiresAt().isAfter(Instant.now()))
            .orElseThrow(() -> new NotFoundException("Story not found or expired"));

        Set<UUID> friendIds = relationshipAccessLookup.listFriendIds(actorId);
        PrivacySettings authorPrivacy = privacyRepository.findById(story.getAuthorId()).orElse(null);
        if (!canViewerSeeAuthorStories(actorId, story.getAuthorId(), friendIds, authorPrivacy)) {
            throw new ForbiddenException("Cannot react to this story");
        }

        if (storyReactionRepository != null) {
            StoryReactionId reactionId = new StoryReactionId(storyId, actorId);
            StoryReaction existing = storyReactionRepository.findById(reactionId).orElse(null);
            if (existing != null && emoji.equals(existing.getEmoji())) {
                storyReactionRepository.delete(existing);
            } else {
                StoryReaction reaction = existing != null ? existing : new StoryReaction();
                reaction.setId(reactionId);
                reaction.setEmoji(emoji);
                storyReactionRepository.save(reaction);
            }
        }
        List<ReactionBadge> badges = loadReactionsByStoryIds(List.of(storyId), actorId)
            .getOrDefault(storyId, List.of());
        return toStoryItem(story, actorId, badges);
    }

    @Transactional
    public void deleteStory(UUID actorId, UUID storyId) {
        findActiveUserOrThrow(actorId);
        Story story = storyRepository.findById(storyId)
            .orElseThrow(() -> new NotFoundException("Story not found"));
        if (!story.getAuthorId().equals(actorId)) {
            throw new ForbiddenException("Only the story owner can delete this story");
        }
        String mediaKey = story.getMediaKey();
        storyRepository.delete(story);
        if (mediaKey != null && !mediaKey.isBlank()) {
            mediaStorageService.deleteMedia(mediaKey);
        }
    }

    @Scheduled(fixedDelay = 300_000)
    @Transactional
    public void purgeExpiredStories() {
        List<Story> expired = storyRepository.findAllByExpiresAtLessThanEqual(Instant.now());
        if (expired.isEmpty()) {
            return;
        }
        storyRepository.deleteAllInBatch(expired);
        for (Story story : expired) {
            if (story.getMediaKey() != null && !story.getMediaKey().isBlank()) {
                mediaStorageService.deleteMedia(story.getMediaKey());
            }
        }
    }

    private boolean canViewerSeeAuthorStories(
        UUID viewerId,
        UUID authorId,
        Set<UUID> friendIds,
        PrivacySettings privacy
    ) {
        if (viewerId.equals(authorId)) {
            return true;
        }
        if (relationshipAccessLookup.isBlockedEitherWay(viewerId, authorId)) {
            return false;
        }
        if (privacy == null) {
            return true;
        }
        if (privacy.getProfileVisibility() == ProfileVisibility.PRIVATE) {
            return false;
        }
        if (privacy.getProfileVisibility() == ProfileVisibility.FRIENDS_ONLY
            && !friendIds.contains(authorId)
            && !relationshipAccessLookup.areFriends(viewerId, authorId)) {
            return false;
        }
        return true;
    }

    private Map<UUID, List<ReactionBadge>> loadReactionsByStoryIds(List<UUID> storyIds, UUID viewerId) {
        if (storyReactionRepository == null || storyIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, List<RawReaction>> grouped = new LinkedHashMap<>();
        for (StoryReaction sr : storyReactionRepository.findByIdStoryIdIn(storyIds)) {
            grouped.computeIfAbsent(sr.getId().storyId(), k -> new ArrayList<>())
                .add(new RawReaction(sr.getEmoji(), sr.getId().userId()));
        }
        Map<UUID, List<ReactionBadge>> out = new LinkedHashMap<>();
        for (Map.Entry<UUID, List<RawReaction>> entry : grouped.entrySet()) {
            out.put(entry.getKey(), ReactionUtils.summarize(entry.getValue(), viewerId));
        }
        return out;
    }

    private StoryItemDto toStoryItem(Story story, UUID viewerId) {
        return toStoryItem(story, viewerId, List.of());
    }

    private StoryItemDto toStoryItem(Story story, UUID viewerId, List<ReactionBadge> reactions) {
        return new StoryItemDto(
            story.getId(),
            story.getMediaKey() != null ? mediaStorageService.resolveMediaUrl(story.getMediaKey()) : null,
            story.getCaption(),
            story.getBackgroundColor(),
            story.getCreatedAt(),
            story.getExpiresAt(),
            story.getAuthorId().equals(viewerId),
            reactions
        );
    }

    private String validateStoryMediaKey(UUID authorId, String rawKey) {
        String trimmed = trimToNull(rawKey);
        if (trimmed == null) {
            return null;
        }
        String requiredPrefix = "post-" + authorId + "-";
        if (!SAFE_KEY_PATTERN.matcher(trimmed).matches() || !trimmed.startsWith(requiredPrefix)) {
            throw new BadRequestException("Invalid story media key");
        }
        return trimmed;
    }

    private User findActiveUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User account not found"));
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
