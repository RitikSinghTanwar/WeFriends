package com.nearmefriends.api.profile;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.interest.InterestController;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.profile.ProfileDtos.MyProfileResponse;
import com.nearmefriends.api.profile.ProfileDtos.PhotoUploadResponse;
import com.nearmefriends.api.profile.ProfileDtos.PrivacySettingsDto;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.JwtAuthenticationFilter;
import com.nearmefriends.api.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest({ProfileController.class, InterestController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class ProfileControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private ProfileService profileService;

    @MockitoBean
    private InterestService interestService;

    @Test
    void interestsCatalogIsPubliclyReadable() throws Exception {
        UUID techId = UUID.randomUUID();
        when(interestService.listActiveInterests())
            .thenReturn(List.of(new InterestDto(techId, "technology", "Technology", "Tech", "Cpu")));

        mockMvc.perform(get("/api/v1/interests"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].slug").value("technology"));
    }

    @Test
    void getMyProfileRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/users/me"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void updateProfileValidatesAndReturnsUpdatedProfile() throws Exception {
        UUID userId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        MyProfileResponse response = new MyProfileResponse(
            userId,
            "aarav@example.com",
            "aarav_sharma",
            "Aarav Sharma",
            "Aarav",
            "Coffee & code",
            null,
            null,
            25,
            true,
            "Bengaluru",
            "Indiranagar",
            List.of("English", "Hindi"),
            "Engineer",
            null,
            Map.of(),
            "AVAILABLE",
            List.of(),
            new PrivacySettingsDto(
                ProfileVisibility.PUBLIC_NEARBY,
                true,
                FriendRequestPolicy.EVERYONE,
                MessagePolicy.FRIENDS_ONLY,
                true
            ),
            Instant.now()
        );

        when(profileService.updateMyProfile(eq(userId), any())).thenReturn(response);

        mockMvc.perform(
                put("/api/v1/users/me/profile")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "displayName": "Aarav",
                          "bio": "Coffee & code",
                          "city": "Bengaluru",
                          "areaLabel": "Indiranagar",
                          "languages": ["English", "Hindi"],
                          "profession": "Engineer",
                          "showAge": true,
                          "availabilityStatus": "AVAILABLE"
                        }
                        """)
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.displayName").value("Aarav"))
            .andExpect(jsonPath("$.city").value("Bengaluru"));
    }

    @Test
    void updateProfilePrefersValidBearerHeaderOverStaleCookie() throws Exception {
        UUID userId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        MyProfileResponse response = new MyProfileResponse(
            userId,
            "aarav@example.com",
            "aarav_sharma",
            "Aarav Sharma",
            "Aarav",
            null,
            null,
            null,
            25,
            true,
            "Bengaluru",
            null,
            List.of(),
            null,
            null,
            Map.of(),
            null,
            List.of(),
            new PrivacySettingsDto(
                ProfileVisibility.PUBLIC_NEARBY,
                true,
                FriendRequestPolicy.EVERYONE,
                MessagePolicy.FRIENDS_ONLY,
                true
            ),
            Instant.now()
        );

        when(profileService.updateMyProfile(eq(userId), any())).thenReturn(response);

        mockMvc.perform(
                put("/api/v1/users/me/profile")
                    .header("Authorization", "Bearer " + jwt)
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, "stale.invalid.cookie"))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "displayName": "Aarav",
                          "languages": [],
                          "socialLinks": {},
                          "showAge": true
                        }
                        """)
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.displayName").value("Aarav"));
    }

    @Test
    void uploadProfilePhotoReturnsAvatarUrl() throws Exception {
        UUID userId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        when(profileService.updateProfilePhoto(eq(userId), any()))
            .thenReturn(new PhotoUploadResponse("/api/v1/media/avatar-123.png"));

        MockMultipartFile file = new MockMultipartFile("file", "me.png", "image/png", new byte[]{1, 2, 3});
        mockMvc.perform(
                multipart("/api/v1/users/me/profile-photo")
                    .file(file)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.avatarUrl").value("/api/v1/media/avatar-123.png"));
    }

    @Test
    void replaceUserInterestsReturnsUpdatedInterests() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID interestId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        when(interestService.replaceUserInterests(eq(userId), eq(List.of(interestId))))
            .thenReturn(List.of(new InterestDto(interestId, "coffee", "Coffee", "Social", "Coffee")));

        mockMvc.perform(
                put("/api/v1/users/me/interests")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"interestIds\":[\"" + interestId + "\"]}")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].slug").value("coffee"));
    }
}

