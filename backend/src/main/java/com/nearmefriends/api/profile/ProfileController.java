package com.nearmefriends.api.profile;

import com.nearmefriends.api.profile.ProfileDtos.MyProfileResponse;
import com.nearmefriends.api.profile.ProfileDtos.PhotoUploadResponse;
import com.nearmefriends.api.profile.ProfileDtos.PrivacySettingsDto;
import com.nearmefriends.api.profile.ProfileDtos.PublicProfileResponse;
import com.nearmefriends.api.profile.ProfileDtos.SelectAvatarPresetRequest;
import com.nearmefriends.api.profile.ProfileDtos.UpdatePrivacyRequest;
import com.nearmefriends.api.profile.ProfileDtos.UpdateProfileRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/users")
public class ProfileController {

    private final ProfileService profileService;

    public ProfileController(ProfileService profileService) {
        this.profileService = profileService;
    }

    @GetMapping("/me")
    public MyProfileResponse getMyProfile(@AuthenticationPrincipal AuthenticatedUser principal) {
        return profileService.getMyProfile(principal.userId());
    }

    @PutMapping("/me/profile")
    public MyProfileResponse updateMyProfile(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody UpdateProfileRequest request
    ) {
        return profileService.updateMyProfile(principal.userId(), request);
    }

    @PutMapping("/me/privacy")
    public PrivacySettingsDto updateMyPrivacy(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody UpdatePrivacyRequest request
    ) {
        return profileService.updateMyPrivacy(principal.userId(), request);
    }

    @DeleteMapping("/me/profile-photo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteProfilePhoto(@AuthenticationPrincipal AuthenticatedUser principal) {
        profileService.deleteProfilePhoto(principal.userId());
    }

    @PostMapping(value = "/me/profile-photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PhotoUploadResponse uploadProfilePhoto(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam("file") MultipartFile file
    ) {
        return profileService.updateProfilePhoto(principal.userId(), file);
    }

    @PutMapping("/me/avatar-preset")
    public PhotoUploadResponse selectAvatarPreset(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody SelectAvatarPresetRequest request
    ) {
        return profileService.selectAvatarPreset(principal.userId(), request);
    }

    @GetMapping("/{userId}")
    public PublicProfileResponse getPublicProfile(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID userId
    ) {
        return profileService.getPublicProfile(principal.userId(), userId);
    }
}

