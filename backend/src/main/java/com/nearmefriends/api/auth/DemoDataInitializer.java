package com.nearmefriends.api.auth;

import com.nearmefriends.api.interest.Interest;
import com.nearmefriends.api.interest.InterestRepository;
import com.nearmefriends.api.interest.UserInterest;
import com.nearmefriends.api.interest.UserInterestRepository;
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
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Ensures baseline demo accounts and pan-India community profiles exist with active discoverable
 * presence across fresh environments (including ephemeral cloud databases) so newly registered users
 * can test discovery, friend requests, calling, and real-time chat right away.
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
        LocalDate dateOfBirth,
        String bio,
        String profession,
        String education,
        List<String> languages,
        String availabilityStatus,
        String city,
        String areaLabel,
        double latitude,
        double longitude,
        List<String> interestSlugs
    ) {
    }

    private static final List<DemoSeedSpec> DEMO_ACCOUNTS = List.of(
        new DemoSeedSpec(
            "demo@nearmefriends.com",
            "Demo User",
            "Demo User",
            "Prefer not to say",
            LocalDate.of(2000, 5, 15),
            "Exploring nearby coffee spots and local tech meetups on Doodle.",
            "Community Explorer",
            "Anna University",
            List.of("English", "Tamil", "Hindi"),
            "Open to coffee chats",
            "Chennai",
            "T. Nagar",
            13.0418,
            80.2341,
            List.of("coffee", "technology", "music", "travel")
        ),
        new DemoSeedSpec(
            "aarav.demo@nearmefriends.com",
            "Aarav Mehta",
            "Aarav",
            "Male",
            LocalDate.of(1999, 7, 10),
            "Frontend engineer, filter coffee fan, and weekend cyclist along ECR.",
            "Frontend Engineer",
            "SRM Institute of Science & Technology",
            List.of("English", "Hindi", "Tamil"),
            "Free this weekend",
            "Chennai",
            "Nungambakkam",
            13.0569,
            80.2425,
            List.of("technology", "programming", "coffee", "sports")
        ),
        new DemoSeedSpec(
            "diya.demo@nearmefriends.com",
            "Diya Nair",
            "Diya",
            "Female",
            LocalDate.of(2000, 11, 22),
            "Indie music curator, street photographer, and evening beach walker.",
            "Visual Designer",
            "Stella Maris College",
            List.of("English", "Malayalam", "Tamil"),
            "Always down for photowalks",
            "Chennai",
            "Alwarpet",
            13.0335,
            80.2518,
            List.of("music", "photography", "art", "coffee")
        ),
        new DemoSeedSpec(
            "rhea.kapoor@nearmefriends.com",
            "Rhea Kapoor",
            "Rhea",
            "Female",
            LocalDate.of(1998, 8, 14),
            "Product designer obsessed with quiet Bandra cafes, film cameras, and coastal sunsets.",
            "Product Designer",
            "NID Ahmedabad",
            List.of("English", "Hindi", "Marathi"),
            "Open to coffee chats",
            "Mumbai",
            "Bandra West",
            19.0596,
            72.8295,
            List.of("art", "photography", "coffee", "travel")
        ),
        new DemoSeedSpec(
            "kabir.sharma@nearmefriends.com",
            "Kabir Sharma",
            "Kabir",
            "Male",
            LocalDate.of(1997, 3, 22),
            "Building AI developer tools in South Delhi. Vinyl collector and midnight chai enthusiast.",
            "ML Engineer",
            "IIT Delhi",
            List.of("English", "Hindi", "Punjabi"),
            "Free this weekend",
            "Delhi",
            "Hauz Khas",
            28.5494,
            77.2001,
            List.of("technology", "programming", "startups", "music")
        ),
        new DemoSeedSpec(
            "ananya.rao@nearmefriends.com",
            "Ananya Rao",
            "Ananya",
            "Female",
            LocalDate.of(1999, 11, 5),
            "Product manager hopping between Indiranagar bookshops, startup mixers, and filter coffee bars.",
            "Product Manager",
            "IIM Bangalore",
            List.of("English", "Kannada", "Hindi"),
            "Looking for meetup buddies",
            "Bengaluru",
            "Indiranagar",
            12.9784,
            77.6408,
            List.of("startups", "business", "coffee", "reading")
        ),
        new DemoSeedSpec(
            "vikram.reddy@nearmefriends.com",
            "Vikram Reddy",
            "Vikram",
            "Male",
            LocalDate.of(1996, 6, 19),
            "Distributed systems architect by day, Irani chai hunter and badminton regular by evening.",
            "Backend Architect",
            "IIIT Hyderabad",
            List.of("English", "Telugu", "Hindi"),
            "Up for badminton or chai",
            "Hyderabad",
            "Jubilee Hills",
            17.4326,
            78.4071,
            List.of("technology", "programming", "sports", "food")
        ),
        new DemoSeedSpec(
            "meera.joshi@nearmefriends.com",
            "Meera Joshi",
            "Meera",
            "Female",
            LocalDate.of(2000, 1, 29),
            "Freelance botanical illustrator sketching around Koregaon Park gardens and acoustic gigs.",
            "Visual Illustrator",
            "Savitribai Phule Pune University",
            List.of("English", "Marathi", "Hindi"),
            "Sketching at local cafes",
            "Pune",
            "Koregaon Park",
            18.5362,
            73.8940,
            List.of("art", "music", "reading", "coffee")
        ),
        new DemoSeedSpec(
            "arjun.sen@nearmefriends.com",
            "Arjun Sen",
            "Arjun",
            "Male",
            LocalDate.of(1997, 9, 12),
            "Documentary photographer documenting heritage trams, cinema clubs, and Park Street eateries.",
            "Documentary Photographer",
            "Jadavpur University",
            List.of("English", "Bengali", "Hindi"),
            "Weekend photowalks",
            "Kolkata",
            "Park Street",
            22.5513,
            88.3526,
            List.of("photography", "movies", "travel", "food")
        ),
        new DemoSeedSpec(
            "kriti.patel@nearmefriends.com",
            "Kriti Patel",
            "Kriti",
            "Female",
            LocalDate.of(1999, 4, 17),
            "Sustainable architect fascinated by stepwells, ceramic design, and Sabarmati morning rides.",
            "Sustainable Architect",
            "CEPT University",
            List.of("English", "Gujarati", "Hindi"),
            "Exploring heritage walks",
            "Ahmedabad",
            "Navrangpura",
            23.0365,
            72.5611,
            List.of("art", "travel", "photography", "business")
        ),
        new DemoSeedSpec(
            "devansh.rathore@nearmefriends.com",
            "Devansh Rathore",
            "Devansh",
            "Male",
            LocalDate.of(1998, 12, 3),
            "Travel writer charting Aravalli trails, hidden havelis, and Jaipur street food spots.",
            "Travel & Culture Writer",
            "University of Rajasthan",
            List.of("English", "Hindi"),
            "Always down for road trips",
            "Jaipur",
            "C-Scheme",
            26.9056,
            75.8027,
            List.of("travel", "trekking", "photography", "food")
        ),
        new DemoSeedSpec(
            "neha.menon@nearmefriends.com",
            "Neha Menon",
            "Neha",
            "Female",
            LocalDate.of(2000, 7, 8),
            "Marine conservation researcher loving Fort Kochi art galleries, monsoons, and acoustic playlists.",
            "Marine Conservationist",
            "CUSAT Kochi",
            List.of("English", "Malayalam", "Hindi"),
            "Sunset walks by the harbour",
            "Kochi",
            "Fort Kochi",
            9.9658,
            76.2421,
            List.of("travel", "photography", "reading", "music")
        ),
        new DemoSeedSpec(
            "rohan.gill@nearmefriends.com",
            "Rohan Gill",
            "Rohan",
            "Male",
            LocalDate.of(1996, 10, 25),
            "Endurance coach organizing sunrise runs around Sukhna Lake and weekend Himachal treks.",
            "Strength & Conditioning Coach",
            "Panjab University",
            List.of("English", "Punjabi", "Hindi"),
            "Morning run club at Sukhna",
            "Chandigarh",
            "Sector 17",
            30.7415,
            76.7830,
            List.of("fitness", "sports", "trekking", "food")
        ),
        new DemoSeedSpec(
            "zoya.khan@nearmefriends.com",
            "Zoya Khan",
            "Zoya",
            "Female",
            LocalDate.of(1999, 2, 14),
            "Culture editor curating Lucknow book circles, classic world cinema nights, and Awadhi food walks.",
            "Editorial Journalist",
            "University of Lucknow",
            List.of("English", "Hindi", "Urdu"),
            "Book club & food trails",
            "Lucknow",
            "Gomti Nagar",
            26.8500,
            81.0000,
            List.of("reading", "movies", "food", "art")
        ),
        new DemoSeedSpec(
            "siddharth.verma@nearmefriends.com",
            "Siddharth Verma",
            "Siddharth",
            "Male",
            LocalDate.of(1997, 5, 30),
            "Bootstrapped SaaS founder mentoring early teams and exploring late-night Sarafa food stalls.",
            "Startup Founder",
            "IIM Indore",
            List.of("English", "Hindi"),
            "Building & founder coffees",
            "Indore",
            "Vijay Nagar",
            22.7533,
            75.8937,
            List.of("startups", "business", "technology", "food")
        ),
        new DemoSeedSpec(
            "priyanka.das@nearmefriends.com",
            "Priyanka Das",
            "Priyanka",
            "Female",
            LocalDate.of(2001, 1, 11),
            "Indie singer-songwriter jamming across Guwahati cafes and planning Meghalaya waterfall hikes.",
            "Indie Musician",
            "Cotton University",
            List.of("English", "Assamese", "Hindi"),
            "Jam sessions & hill treks",
            "Guwahati",
            "Zoo Road",
            26.1665,
            91.7782,
            List.of("music", "trekking", "travel", "coffee")
        ),
        new DemoSeedSpec(
            "aditya.mohanty@nearmefriends.com",
            "Aditya Mohanty",
            "Aditya",
            "Male",
            LocalDate.of(1998, 8, 9),
            "Game programmer building co-op shaders, pixel art worlds, and weekend board-game nights.",
            "Indie Game Developer",
            "NIT Rourkela",
            List.of("English", "Odia", "Hindi"),
            "Co-op gaming & espresso",
            "Bhubaneswar",
            "Saheed Nagar",
            20.2898,
            85.8442,
            List.of("gaming", "programming", "movies", "coffee")
        ),
        new DemoSeedSpec(
            "sana.mir@nearmefriends.com",
            "Sana Mir",
            "Sana",
            "Female",
            LocalDate.of(2000, 9, 18),
            "Studio ceramicist and mountain trekker capturing Kashmir alpine lakes and handcrafted pottery.",
            "Ceramic Artist",
            "University of Kashmir",
            List.of("English", "Kashmiri", "Hindi"),
            "Planning alpine meadow treks",
            "Srinagar",
            "Dal Lake Boulevard",
            34.0837,
            74.7973,
            List.of("trekking", "art", "photography", "travel")
        )
    );

    private final UserRepository userRepository;
    private final UserRoleRepository roleRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final LocationSharingPreferenceRepository locationPrefRepository;
    private final UserLocationRepository locationRepository;
    private final InterestRepository interestRepository;
    private final UserInterestRepository userInterestRepository;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transactionTemplate;

    public DemoDataInitializer(
        UserRepository userRepository,
        UserRoleRepository roleRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        LocationSharingPreferenceRepository locationPrefRepository,
        UserLocationRepository locationRepository,
        InterestRepository interestRepository,
        UserInterestRepository userInterestRepository,
        PasswordEncoder passwordEncoder,
        TransactionTemplate transactionTemplate
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.locationPrefRepository = locationPrefRepository;
        this.locationRepository = locationRepository;
        this.interestRepository = interestRepository;
        this.userInterestRepository = userInterestRepository;
        this.passwordEncoder = passwordEncoder;
        this.transactionTemplate = transactionTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(7, ChronoUnit.DAYS);
        Map<String, UUID> interestIdsBySlug = interestRepository.findAllByIsActiveTrueOrderByCategoryAscNameAsc()
            .stream()
            .collect(Collectors.toMap(
                i -> i.getSlug().toLowerCase(Locale.ROOT),
                Interest::getId,
                (a, b) -> a
            ));
        String[] encodedDemoPassword = new String[1];

        for (DemoSeedSpec spec : DEMO_ACCOUNTS) {
            try {
                transactionTemplate.executeWithoutResult(status ->
                    ensureDemoAccount(spec, now, expiresAt, interestIdsBySlug, encodedDemoPassword)
                );
            } catch (Exception ex) {
                log.warn("Skipped demo seed initialization for {}: {}", spec.email(), ex.getMessage());
            }
        }
    }

    private void ensureDemoAccount(
        DemoSeedSpec spec,
        Instant now,
        Instant expiresAt,
        Map<String, UUID> interestIdsBySlug,
        String[] encodedDemoPassword
    ) {
        User user = userRepository.findByEmailIgnoreCase(spec.email()).orElse(null);
        if (user == null) {
            if (encodedDemoPassword[0] == null) {
                encodedDemoPassword[0] = passwordEncoder.encode("Demo@12345");
            }
            user = new User();
            user.setEmail(spec.email());
            user.setFullName(spec.fullName());
            user.setCity(spec.city());
            user.setPasswordHash(encodedDemoPassword[0]);
            user.setDateOfBirth(spec.dateOfBirth());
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
            p.setProfession(spec.profession());
            p.setEducation(spec.education());
            p.setLanguages(spec.languages());
            p.setAvailabilityStatus(spec.availabilityStatus());
            p.setShowAge(true);
            return p;
        });
        if (profile.getGender() == null || profile.getGender().isBlank()) {
            profile.setGender(spec.gender());
        }
        if (profile.getBio() == null || profile.getBio().isBlank()) {
            profile.setBio(spec.bio());
        }
        if (profile.getProfession() == null || profile.getProfession().isBlank()) {
            profile.setProfession(spec.profession());
        }
        if (profile.getEducation() == null || profile.getEducation().isBlank()) {
            profile.setEducation(spec.education());
        }
        if (profile.getLanguages() == null || profile.getLanguages().isEmpty()) {
            profile.setLanguages(spec.languages());
        }
        if (profile.getAvailabilityStatus() == null || profile.getAvailabilityStatus().isBlank()) {
            profile.setAvailabilityStatus(spec.availabilityStatus());
        }
        profileRepository.saveAndFlush(profile);

        if (userInterestRepository.findActiveInterestsByUserId(persisted.getId()).isEmpty()
            && !spec.interestSlugs().isEmpty()) {
            List<UserInterest> links = spec.interestSlugs().stream()
                .map(slug -> interestIdsBySlug.get(slug.toLowerCase(Locale.ROOT)))
                .filter(id -> id != null)
                .distinct()
                .map(interestId -> {
                    UserInterest ui = new UserInterest();
                    ui.setUserId(persisted.getId());
                    ui.setInterestId(interestId);
                    return ui;
                })
                .toList();
            if (!links.isEmpty()) {
                userInterestRepository.saveAll(links);
            }
        }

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
