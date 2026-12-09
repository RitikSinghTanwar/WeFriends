package com.nearmefriends.api.profile;

import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class ProfileDtos {

    private ProfileDtos() {
    }

    public record PrivacySettingsDto(
        ProfileVisibility profileVisibility,
        boolean discoverable,
        FriendRequestPolicy friendRequestPolicy,
        MessagePolicy messagePolicy,
        boolean showOnlineStatus
    ) {
        public static PrivacySettingsDto from(PrivacySettings settings) {
            return new PrivacySettingsDto(
                settings.getProfileVisibility(),
                settings.isDiscoverable(),
                settings.getFriendRequestPolicy(),
                settings.getMessagePolicy(),
                settings.isShowOnlineStatus()
            );
        }
    }

    public record MyProfileResponse(
        UUID userId,
        String email,
        String username,
        String fullName,
        String displayName,
        String bio,
        String avatarUrl,
        String coverUrl,
        int age,
        boolean showAge,
        String city,
        String areaLabel,
        List<String> languages,
        String profession,
        String education,
        Map<String, String> socialLinks,
        String availabilityStatus,
        List<InterestDto> interests,
        PrivacySettingsDto privacySettings,
        Instant memberSince,
        String gender
    ) {
        public MyProfileResponse(
            UUID userId,
            String email,
            String username,
            String fullName,
            String displayName,
            String bio,
            String avatarUrl,
            String coverUrl,
            int age,
            boolean showAge,
            String city,
            String areaLabel,
            List<String> languages,
            String profession,
            String education,
            Map<String, String> socialLinks,
            String availabilityStatus,
            List<InterestDto> interests,
            PrivacySettingsDto privacySettings,
            Instant memberSince
        ) {
            this(
                userId, email, username, fullName, displayName, bio, avatarUrl, coverUrl, age, showAge,
                city, areaLabel, languages, profession, education, socialLinks, availabilityStatus,
                interests, privacySettings, memberSince, null
            );
        }
    }

    public record PublicProfileResponse(
        UUID userId,
        String displayName,
        String bio,
        String avatarUrl,
        String coverUrl,
        Integer age,
        String city,
        String areaLabel,
        List<String> languages,
        String profession,
        String education,
        Map<String, String> socialLinks,
        String availabilityStatus,
        List<InterestDto> interests,
        List<InterestDto> sharedInterests,
        int mutualFriendsCount,
        boolean isFriend,
        Instant memberSince,
        String gender
    ) {
        public PublicProfileResponse(
            UUID userId,
            String displayName,
            String bio,
            String avatarUrl,
            String coverUrl,
            Integer age,
            String city,
            String areaLabel,
            List<String> languages,
            String profession,
            String education,
            Map<String, String> socialLinks,
            String availabilityStatus,
            List<InterestDto> interests,
            List<InterestDto> sharedInterests,
            int mutualFriendsCount,
            boolean isFriend,
            Instant memberSince
        ) {
            this(
                userId, displayName, bio, avatarUrl, coverUrl, age, city, areaLabel, languages,
                profession, education, socialLinks, availabilityStatus, interests, sharedInterests,
                mutualFriendsCount, isFriend, memberSince, null
            );
        }
    }

    public record UpdateProfileRequest(
        @NotBlank(message = "Display name is required")
        @Size(min = 2, max = 100, message = "Display name must be between 2 and 100 characters")
        String displayName,

        @Size(max = 500, message = "Bio cannot exceed 500 characters")
        String bio,

        @Size(max = 100, message = "City cannot exceed 100 characters")
        String city,

        @Size(max = 120, message = "Area label cannot exceed 120 characters")
        String areaLabel,

        @Size(max = 10, message = "Maximum 10 languages allowed")
        List<@NotBlank @Size(max = 40) String> languages,

        @Size(max = 120, message = "Profession cannot exceed 120 characters")
        String profession,

        @Size(max = 120, message = "Education cannot exceed 120 characters")
        String education,

        @Size(max = 6, message = "Maximum 6 social links allowed")
        Map<@NotBlank @Size(max = 30) String, @Size(max = 250) String> socialLinks,

        boolean showAge,

        @Size(max = 32, message = "Availability status cannot exceed 32 characters")
        String availabilityStatus,

        @Size(max = 40, message = "Gender cannot exceed 40 characters")
        String gender
    ) {
        public UpdateProfileRequest(
            String displayName,
            String bio,
            String city,
            String areaLabel,
            List<String> languages,
            String profession,
            String education,
            Map<String, String> socialLinks,
            boolean showAge,
            String availabilityStatus
        ) {
            this(
                displayName, bio, city, areaLabel, languages, profession, education,
                socialLinks, showAge, availabilityStatus, null
            );
        }
    }

    public record UpdatePrivacyRequest(
        @NotNull(message = "Profile visibility is required")
        ProfileVisibility profileVisibility,
        boolean discoverable,
        @NotNull(message = "Friend request policy is required")
        FriendRequestPolicy friendRequestPolicy,
        @NotNull(message = "Message policy is required")
        MessagePolicy messagePolicy,
        boolean showOnlineStatus
    ) {
    }

    public record PhotoUploadResponse(String avatarUrl) {
    }

    public record SelectAvatarPresetRequest(
        @NotBlank(message = "Avatar preset is required")
        @Pattern(
            regexp = "^[a-zA-Z0-9_-]{2,48}$",
            message = "Avatar preset may contain 2-48 letters, digits, hyphens, or underscores"
        )
        String presetId
    ) {
    }
}

