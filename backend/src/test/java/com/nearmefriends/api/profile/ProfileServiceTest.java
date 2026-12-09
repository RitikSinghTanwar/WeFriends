package com.nearmefriends.api.profile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.profile.ProfileDtos.SelectAvatarPresetRequest;
import com.nearmefriends.api.profile.ProfileDtos.UpdateProfileRequest;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ProfileServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private PrivacySettingsRepository privacyRepository;
    @Mock
    private InterestService interestService;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;

    private ProfileService profileService;

    @BeforeEach
    void setUp() {
        profileService = new ProfileService(
            userRepository,
            profileRepository,
            privacyRepository,
            interestService,
            mediaStorageService,
            relationshipAccessLookup
        );
    }

    @Test
    void getPublicProfileRejectsPrivateProfile() {
        UUID viewerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId)));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, targetId)).thenReturn(false);

        PrivacySettings privacy = new PrivacySettings();
        privacy.setUserId(targetId);
        privacy.setProfileVisibility(ProfileVisibility.PRIVATE);
        when(privacyRepository.findById(targetId)).thenReturn(Optional.of(privacy));

        assertThrows(ForbiddenException.class, () -> profileService.getPublicProfile(viewerId, targetId));
    }

    @Test
    void getPublicProfileRestrictsFriendsOnlyToFriends() {
        UUID viewerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId)));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, targetId)).thenReturn(false);

        PrivacySettings privacy = new PrivacySettings();
        privacy.setUserId(targetId);
        privacy.setProfileVisibility(ProfileVisibility.FRIENDS_ONLY);
        when(privacyRepository.findById(targetId)).thenReturn(Optional.of(privacy));
        when(relationshipAccessLookup.areFriends(viewerId, targetId)).thenReturn(false);

        assertThrows(ForbiddenException.class, () -> profileService.getPublicProfile(viewerId, targetId));
    }

    @Test
    void getPublicProfileHidesAgeAndComputesSharedInterests() {
        UUID viewerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        UUID techId = UUID.randomUUID();
        UUID musicId = UUID.randomUUID();

        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId)));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, targetId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(viewerId, targetId)).thenReturn(true);

        PrivacySettings privacy = new PrivacySettings();
        privacy.setUserId(targetId);
        privacy.setProfileVisibility(ProfileVisibility.FRIENDS_ONLY);
        when(privacyRepository.findById(targetId)).thenReturn(Optional.of(privacy));

        UserProfile profile = new UserProfile();
        profile.setUserId(targetId);
        profile.setDisplayName("Diya");
        profile.setShowAge(false);
        when(profileRepository.findById(targetId)).thenReturn(Optional.of(profile));

        InterestDto tech = new InterestDto(techId, "technology", "Technology", "Tech", "Cpu");
        InterestDto music = new InterestDto(musicId, "music", "Music", "Arts", "Music");
        when(interestService.getUserInterests(targetId)).thenReturn(List.of(tech, music));
        when(interestService.getUserInterests(viewerId)).thenReturn(List.of(tech));

        var result = profileService.getPublicProfile(viewerId, targetId);
        assertNull(result.age());
        assertEquals(1, result.sharedInterests().size());
        assertEquals("technology", result.sharedInterests().get(0).slug());
    }

    @Test
    void getPublicProfileHidesBlockedUserWithNotFound() {
        UUID viewerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId)));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, targetId)).thenReturn(true);

        assertThrows(NotFoundException.class, () -> profileService.getPublicProfile(viewerId, targetId));
    }

    @Test
    void updateProfileRejectsJavascriptSocialLink() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser(userId)));
        when(profileRepository.findById(userId)).thenReturn(Optional.of(new UserProfile()));

        UpdateProfileRequest badRequest = new UpdateProfileRequest(
            "Aarav",
            "Bio",
            "Bengaluru",
            null,
            List.of("English"),
            null,
            null,
            Map.of("website", "javascript:alert(1)"),
            true,
            null
        );

        assertThrows(BadRequestException.class, () -> profileService.updateMyProfile(userId, badRequest));
    }

    @Test
    void getMyProfileCreatesDefaultsLazily() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser(userId)));
        when(profileRepository.findById(userId)).thenReturn(Optional.empty());
        when(profileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(privacyRepository.findById(userId)).thenReturn(Optional.empty());
        when(privacyRepository.save(any(PrivacySettings.class))).thenAnswer(inv -> inv.getArgument(0));
        when(interestService.getUserInterests(userId)).thenReturn(List.of());

        var myProfile = profileService.getMyProfile(userId);
        assertEquals("Aarav Sharma", myProfile.displayName());
        assertEquals(ProfileVisibility.PUBLIC_NEARBY, myProfile.privacySettings().profileVisibility());
    }

    @Test
    void selectAvatarPresetStoresToonKeyAndDeletesUploadedPhotoOnly() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser(userId)));

        UserProfile profile = new UserProfile();
        profile.setUserId(userId);
        profile.setDisplayName("Aarav Sharma");
        profile.setAvatarKey("avatar-old.jpg");
        when(profileRepository.findById(userId)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaStorageService.resolveMediaUrl("toon:sunny")).thenReturn("toon:sunny");

        var response = profileService.selectAvatarPreset(userId, new SelectAvatarPresetRequest("Sunny"));
        assertEquals("toon:sunny", response.avatarUrl());
        assertEquals("toon:sunny", profile.getAvatarKey());
        verify(mediaStorageService).deleteMedia("avatar-old.jpg");
    }

    @Test
    void deleteProfilePhotoClearsToonPresetWithoutDeletingMediaFile() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser(userId)));

        UserProfile profile = new UserProfile();
        profile.setUserId(userId);
        profile.setDisplayName("Aarav Sharma");
        profile.setAvatarKey("toon:milo");
        when(profileRepository.findById(userId)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        profileService.deleteProfilePhoto(userId);
        assertNull(profile.getAvatarKey());
        verify(mediaStorageService, never()).deleteMedia("toon:milo");
    }

    private User activeUser(UUID userId) {
        User user = new User();
        user.setId(userId);
        user.setEmail("aarav@example.com");
        user.setFullName("Aarav Sharma");
        user.setCity("Bengaluru");
        user.setPasswordHash("hashed");
        user.setDateOfBirth(LocalDate.now().minusYears(25));
        user.setStatus(UserStatus.ACTIVE);
        return user;
    }
}

