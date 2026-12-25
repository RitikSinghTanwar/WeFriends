package com.nearmefriends.api.profile;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.ProfileUpdatedEvent;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.profile.ProfileDtos.MyProfileResponse;
import com.nearmefriends.api.profile.ProfileDtos.PhotoUploadResponse;
import com.nearmefriends.api.profile.ProfileDtos.PrivacySettingsDto;
import com.nearmefriends.api.profile.ProfileDtos.PublicProfileResponse;
import com.nearmefriends.api.profile.ProfileDtos.SelectAvatarPresetRequest;
import com.nearmefriends.api.profile.ProfileDtos.UpdatePrivacyRequest;
import com.nearmefriends.api.profile.ProfileDtos.UpdateProfileRequest;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.HashMap;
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
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("!dev-no-db")
public class ProfileService {

    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final InterestService interestService;
    private final MediaStorageService mediaStorageService;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final ApplicationEventPublisher eventPublisher;

    public ProfileService(
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        InterestService interestService,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup
    ) {
        this(
            userRepository,
            profileRepository,
            privacyRepository,
            interestService,
            mediaStorageService,
            relationshipAccessLookup,
            null
        );
    }

    @Autowired
    public ProfileService(
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        InterestService interestService,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup,
        @Autowired(required = false) ApplicationEventPublisher eventPublisher
    ) {
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.interestService = interestService;
        this.mediaStorageService = mediaStorageService;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public MyProfileResponse getMyProfile(UUID userId) {
        User user = findActiveUserOrThrow(userId);
        UserProfile profile = getOrCreateProfile(user);
        PrivacySettings privacy = getOrCreatePrivacySettings(userId);
        List<InterestDto> interests = interestService.getUserInterests(userId);
        return toMyProfileResponse(user, profile, privacy, interests);
    }

    @Transactional
    public MyProfileResponse updateMyProfile(UUID userId, UpdateProfileRequest request) {
        User user = findActiveUserOrThrow(userId);
        UserProfile profile = getOrCreateProfile(user);

        profile.setDisplayName(request.displayName().trim());
        profile.setBio(trimToNull(request.bio()));
        profile.setCity(trimToNull(request.city()));
        profile.setAreaLabel(trimToNull(request.areaLabel()));
        profile.setProfession(trimToNull(request.profession()));
        profile.setEducation(trimToNull(request.education()));
        profile.setShowAge(request.showAge());
        profile.setAvailabilityStatus(trimToNull(request.availabilityStatus()));
        profile.setGender(trimToNull(request.gender()));
        profile.setLanguages(sanitizeLanguages(request.languages()));
        profile.setSocialLinks(sanitizeSocialLinks(request.socialLinks()));

        UserProfile saved = profileRepository.save(profile);
        publishProfileUpdated(userId, "PROFILE");
        PrivacySettings privacy = getOrCreatePrivacySettings(userId);
        List<InterestDto> interests = interestService.getUserInterests(userId);
        return toMyProfileResponse(user, saved, privacy, interests);
    }

    @Transactional
    public PrivacySettingsDto updateMyPrivacy(UUID userId, UpdatePrivacyRequest request) {
        findActiveUserOrThrow(userId);
        PrivacySettings settings = getOrCreatePrivacySettings(userId);
        settings.setProfileVisibility(request.profileVisibility());
        settings.setDiscoverable(request.discoverable());
        settings.setFriendRequestPolicy(request.friendRequestPolicy());
        settings.setMessagePolicy(request.messagePolicy());
        settings.setShowOnlineStatus(request.showOnlineStatus());
        PrivacySettingsDto result = PrivacySettingsDto.from(privacyRepository.save(settings));
        publishProfileUpdated(userId, "PRIVACY");
        return result;
    }

    @Transactional
    public void deleteProfilePhoto(UUID userId) {
        User user = findActiveUserOrThrow(userId);
        UserProfile profile = getOrCreateProfile(user);
        String existingKey = profile.getAvatarKey();
        if (existingKey != null) {
            profile.setAvatarKey(null);
            profileRepository.save(profile);
            publishProfileUpdated(userId, "AVATAR");
            if (!MediaStorageService.isToonAvatarKey(existingKey)) {
                mediaStorageService.deleteMedia(existingKey);
            }
        }
    }

    @Transactional
    public PhotoUploadResponse updateProfilePhoto(UUID userId, MultipartFile file) {
        User user = findActiveUserOrThrow(userId);
        UserProfile profile = getOrCreateProfile(user);
        String previousKey = profile.getAvatarKey();
        String objectKey = mediaStorageService.storeProfilePhoto(userId, file);
        profile.setAvatarKey(objectKey);
        profileRepository.save(profile);
        publishProfileUpdated(userId, "AVATAR");
        if (previousKey != null && !MediaStorageService.isToonAvatarKey(previousKey)) {
            mediaStorageService.deleteMedia(previousKey);
        }
        return new PhotoUploadResponse(mediaStorageService.resolveMediaUrl(objectKey));
    }

    @Transactional
    public PhotoUploadResponse selectAvatarPreset(UUID userId, SelectAvatarPresetRequest request) {
        User user = findActiveUserOrThrow(userId);
        UserProfile profile = getOrCreateProfile(user);
        String previousKey = profile.getAvatarKey();
        String presetKey = MediaStorageService.TOON_AVATAR_PREFIX
            + request.presetId().trim().toLowerCase(Locale.ROOT);
        profile.setAvatarKey(presetKey);
        profileRepository.save(profile);
        publishProfileUpdated(userId, "AVATAR");
        if (previousKey != null && !MediaStorageService.isToonAvatarKey(previousKey)) {
            mediaStorageService.deleteMedia(previousKey);
        }
        return new PhotoUploadResponse(mediaStorageService.resolveMediaUrl(presetKey));
    }

    @Transactional(readOnly = true)
    public PublicProfileResponse getPublicProfile(UUID viewerId, UUID targetUserId) {
        User targetUser = userRepository.findById(targetUserId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User profile not found"));

        boolean isSelf = viewerId.equals(targetUserId);
        if (!isSelf && relationshipAccessLookup.isBlockedEitherWay(viewerId, targetUserId)) {
            throw new NotFoundException("User profile not found");
        }

        PrivacySettings privacy = privacyRepository.findById(targetUserId)
            .orElseGet(() -> defaultPrivacySettings(targetUserId));
        boolean areFriends = !isSelf && relationshipAccessLookup.areFriends(viewerId, targetUserId);

        if (!isSelf) {
            if (privacy.getProfileVisibility() == ProfileVisibility.PRIVATE) {
                throw new ForbiddenException("This profile is private");
            }
            if (privacy.getProfileVisibility() == ProfileVisibility.FRIENDS_ONLY && !areFriends) {
                throw new ForbiddenException("This profile is visible to friends only");
            }
        }

        UserProfile profile = profileRepository.findById(targetUserId)
            .orElseGet(() -> defaultProfile(targetUser));

        List<InterestDto> targetInterests = interestService.getUserInterests(targetUserId);
        List<InterestDto> sharedInterests = isSelf
            ? targetInterests
            : computeSharedInterests(viewerId, targetInterests);

        Integer visibleAge = (profile.isShowAge() || isSelf) ? calculateAge(targetUser.getDateOfBirth()) : null;
        int mutualFriends = isSelf ? 0 : relationshipAccessLookup.countMutualFriends(viewerId, targetUserId);

        return new PublicProfileResponse(
            targetUser.getId(),
            profile.getDisplayName(),
            profile.getBio(),
            mediaStorageService.resolveMediaUrl(profile.getAvatarKey()),
            mediaStorageService.resolveMediaUrl(profile.getCoverKey()),
            visibleAge,
            profile.getCity(),
            profile.getAreaLabel(),
            profile.getLanguages(),
            profile.getProfession(),
            profile.getEducation(),
            profile.getSocialLinks(),
            profile.getAvailabilityStatus(),
            targetInterests,
            sharedInterests,
            mutualFriends,
            areFriends,
            targetUser.getCreatedAt(),
            profile.getGender()
        );
    }

    private User findActiveUserOrThrow(UUID userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new NotFoundException("User account not found"));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Account is not active");
        }
        return user;
    }

    private UserProfile getOrCreateProfile(User user) {
        return profileRepository.findById(user.getId())
            .orElseGet(() -> profileRepository.save(defaultProfile(user)));
    }

    private PrivacySettings getOrCreatePrivacySettings(UUID userId) {
        return privacyRepository.findById(userId)
            .orElseGet(() -> privacyRepository.save(defaultPrivacySettings(userId)));
    }

    private UserProfile defaultProfile(User user) {
        UserProfile profile = new UserProfile();
        profile.setUserId(user.getId());
        profile.setDisplayName(user.getFullName());
        profile.setCity(user.getCity());
        return profile;
    }

    private PrivacySettings defaultPrivacySettings(UUID userId) {
        PrivacySettings settings = new PrivacySettings();
        settings.setUserId(userId);
        return settings;
    }

    private List<InterestDto> computeSharedInterests(UUID viewerId, List<InterestDto> targetInterests) {
        Set<UUID> viewerInterestIds = interestService.getUserInterests(viewerId).stream()
            .map(InterestDto::id)
            .collect(Collectors.toSet());
        return targetInterests.stream()
            .filter(i -> viewerInterestIds.contains(i.id()))
            .toList();
    }

    private List<String> sanitizeLanguages(List<String> languages) {
        if (languages == null) {
            return List.of();
        }
        return languages.stream()
            .map(String::trim)
            .filter(s -> !s.isBlank())
            .distinct()
            .toList();
    }

    private Map<String, String> sanitizeSocialLinks(Map<String, String> rawLinks) {
        if (rawLinks == null || rawLinks.isEmpty()) {
            return Map.of();
        }
        Map<String, String> clean = new HashMap<>();
        for (Map.Entry<String, String> entry : rawLinks.entrySet()) {
            String key = entry.getKey().trim().toLowerCase(Locale.ROOT);
            String value = entry.getValue() != null ? entry.getValue().trim() : "";
            if (value.isBlank()) {
                continue;
            }
            String lowerVal = value.toLowerCase(Locale.ROOT);
            if (lowerVal.startsWith("javascript:") || lowerVal.startsWith("data:")) {
                throw new BadRequestException("Invalid social link URL scheme");
            }
            clean.put(key, value);
        }
        return clean;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void publishProfileUpdated(UUID userId, String kind) {
        if (eventPublisher != null && userId != null) {
            eventPublisher.publishEvent(new ProfileUpdatedEvent(userId, kind));
        }
    }

    private int calculateAge(LocalDate dob) {
        return Period.between(dob, LocalDate.now(ZoneOffset.UTC)).getYears();
    }

    private MyProfileResponse toMyProfileResponse(
        User user,
        UserProfile profile,
        PrivacySettings privacy,
        List<InterestDto> interests
    ) {
        return new MyProfileResponse(
            user.getId(),
            user.getEmail(),
            user.getUsername(),
            user.getFullName(),
            profile.getDisplayName(),
            profile.getBio(),
            mediaStorageService.resolveMediaUrl(profile.getAvatarKey()),
            mediaStorageService.resolveMediaUrl(profile.getCoverKey()),
            calculateAge(user.getDateOfBirth()),
            profile.isShowAge(),
            profile.getCity(),
            profile.getAreaLabel(),
            profile.getLanguages(),
            profile.getProfession(),
            profile.getEducation(),
            profile.getSocialLinks(),
            profile.getAvailabilityStatus(),
            interests,
            PrivacySettingsDto.from(privacy),
            user.getCreatedAt(),
            profile.getGender()
        );
    }
}

