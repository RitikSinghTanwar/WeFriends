package com.nearmefriends.api.auth;

import com.nearmefriends.api.location.LocationPrecisionMode;
import com.nearmefriends.api.location.LocationSharingPreference;
import com.nearmefriends.api.location.LocationSharingPreferenceRepository;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.profile.FriendRequestPolicy;
import com.nearmefriends.api.profile.MessagePolicy;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.user.RoleName;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserRole;
import com.nearmefriends.api.user.UserRoleRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Ensures baseline demo accounts exist and keep active discoverable presence across fresh
 * environments (including ephemeral cloud databases) so newly registered users can test
 * discovery, friend requests, and real-time chat right away.
 */
@Component
@Profile("!dev-no-db")
public class DemoDataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataInitializer.class);

    private record DemoSeedSpec(
        String email,
        String fullName,
        String displayName,
        String gender,
        String bio,
        String city,
        String areaLabel,
        double latitude,
        double longitude
    ) {
    }

    private static final List<DemoSeedSpec> DEMO_ACCOUNTS = List.of(
        new DemoSeedSpec(
            "demo@nearmefriends.com",
            "Demo User",
            "Demo User",
            "Prefer not to say",
            "Exploring nearby coffee spots and local tech meetups on Doodle.",
            "Chennai",
            "T. Nagar",
            13.0418,
            80.2341
        ),
        new DemoSeedSpec(
            "aarav.demo@nearmefriends.com",
            "Aarav Mehta",
            "Aarav",
            "Male",
            "Frontend engineer, filter coffee fan, and weekend cyclist.",
            "Chennai",
            "Nungambakkam",
            13.0569,
            80.2425
        ),
        new DemoSeedSpec(
            "diya.demo@nearmefriends.com",
            "Diya Nair",
            "Diya",
            "Female",
            "Indie music, street photography, and evening beach walks.",
            "Chennai",
            "Alwarpet",
            13.0335,
            80.2518
        )
    );

    private final UserRepository userRepository;
    private final UserRoleRepository roleRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final LocationSharingPreferenceRepository locationPrefRepository;
    private final UserLocationRepository locationRepository;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transactionTemplate;

    public DemoDataInitializer(
        UserRepository userRepository,
        UserRoleRepository roleRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        LocationSharingPreferenceRepository locationPrefRepository,
        UserLocationRepository locationRepository,
        PasswordEncoder passwordEncoder,
        TransactionTemplate transactionTemplate
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.locationPrefRepository = locationPrefRepository;
        this.locationRepository = locationRepository;
        this.passwordEncoder = passwordEncoder;
        this.transactionTemplate = transactionTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(7, ChronoUnit.DAYS);
        for (DemoSeedSpec spec : DEMO_ACCOUNTS) {
            try {
                transactionTemplate.executeWithoutResult(status -> ensureDemoAccount(spec, now, expiresAt));
            } catch (Exception ex) {
                log.warn("Skipped demo seed initialization for {}: {}", spec.email(), ex.getMessage());
            }
        }
    }

    private void ensureDemoAccount(DemoSeedSpec spec, Instant now, Instant expiresAt) {
        User user = userRepository.findByEmailIgnoreCase(spec.email()).orElse(null);
        if (user == null) {
            user = new User();
            user.setEmail(spec.email());
            user.setFullName(spec.fullName());
            user.setCity(spec.city());
            user.setPasswordHash(passwordEncoder.encode("Demo@12345"));
            user.setDateOfBirth(LocalDate.of(2000, 5, 15));
            user.setStatus(UserStatus.ACTIVE);
            user.setEmailVerifiedAt(now);
            user = userRepository.saveAndFlush(user);

            UserRole role = new UserRole();
            role.setUserId(user.getId());
            role.setRole(RoleName.ROLE_USER);
            roleRepository.save(role);
        }

        final User persisted = user;
        UserProfile profile = profileRepository.findById(persisted.getId()).orElseGet(() -> {
            UserProfile p = new UserProfile();
            p.setUserId(persisted.getId());
            p.setDisplayName(spec.displayName());
            p.setBio(spec.bio());
            p.setCity(spec.city());
            p.setAreaLabel(spec.areaLabel());
            p.setGender(spec.gender());
            return p;
        });
        if (profile.getGender() == null || profile.getGender().isBlank()) {
            profile.setGender(spec.gender());
        }
        profileRepository.saveAndFlush(profile);

        PrivacySettings privacy = privacyRepository.findById(persisted.getId()).orElseGet(() -> {
            PrivacySettings ps = new PrivacySettings();
            ps.setUserId(persisted.getId());
            ps.setProfileVisibility(ProfileVisibility.PUBLIC_NEARBY);
            ps.setDiscoverable(true);
            ps.setFriendRequestPolicy(FriendRequestPolicy.EVERYONE);
            ps.setMessagePolicy(MessagePolicy.EVERYONE);
            ps.setShowOnlineStatus(true);
            return ps;
        });
        privacyRepository.saveAndFlush(privacy);

        LocationSharingPreference locPref = locationPrefRepository.findById(persisted.getId()).orElseGet(() -> {
            LocationSharingPreference lp = new LocationSharingPreference();
            lp.setUserId(persisted.getId());
            return lp;
        });
        locPref.setSharingEnabled(true);
        locPref.setDefaultRadiusKm(10);
        locPref.setPrecisionMode(LocationPrecisionMode.APPROXIMATE);
        locPref.setTtlMinutes(240);
        locationPrefRepository.saveAndFlush(locPref);

        locationRepository.upsertLocation(
            persisted.getId(),
            spec.latitude(),
            spec.longitude(),
            150,
            now,
            expiresAt
        );
    }
}
