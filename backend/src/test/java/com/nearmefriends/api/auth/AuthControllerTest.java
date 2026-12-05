package com.nearmefriends.api.auth;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.auth.AuthDtos.AuthUserResponse;
import com.nearmefriends.api.auth.AuthDtos.MessageResponse;
import com.nearmefriends.api.auth.AuthService.AuthSessionResult;
import com.nearmefriends.api.common.ApiExceptions.UnauthorizedException;
import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.JwtAuthenticationFilter;
import com.nearmefriends.api.security.JwtService;
import com.nearmefriends.api.security.RateLimitService;
import com.nearmefriends.api.user.UserStatus;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AuthController.class)
@Import({
    SecurityConfig.class,
    JwtAuthenticationFilter.class,
    JwtService.class,
    CookieService.class,
    RateLimitService.class
})
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private AuthService authService;

    @Test
    void csrfEndpointIssuesXsrfCookie() throws Exception {
        mockMvc.perform(get("/api/v1/auth/csrf"))
            .andExpect(status().isOk())
            .andExpect(cookie().exists("XSRF-TOKEN"));
    }

    @Test
    void registerWorksWithoutCookieCsrfTokenAndReturnsValidationErrors() throws Exception {
        mockMvc.perform(
                post("/api/v1/auth/register")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "fullName": "A",
                          "email": "not-an-email",
                          "password": "short",
                          "acceptTerms": false,
                          "acceptPrivacy": false
                        }
                        """)
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Validation Error"));
    }

    @Test
    void cookieAuthenticatedMutationStillRequiresCsrfToken() throws Exception {
        UUID userId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        mockMvc.perform(
                post("/api/v1/auth/deactivate")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"password\":\"StrongPassword123\"}")
            )
            .andExpect(status().isForbidden());
    }

    @Test
    void registerRejectsInvalidPayloadWithValidationErrors() throws Exception {
        mockMvc.perform(
                post("/api/v1/auth/register")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "fullName": "A",
                          "email": "not-an-email",
                          "password": "short",
                          "acceptTerms": false,
                          "acceptPrivacy": false
                        }
                        """)
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Validation Error"))
            .andExpect(jsonPath("$.errors.email").exists());
    }

    @Test
    void registerReturnsCreatedOnValidAdultPayload() throws Exception {
        when(authService.register(any(), anyString()))
            .thenReturn(new MessageResponse("Registration successful. Please verify your email before logging in."));

        mockMvc.perform(
                post("/api/v1/auth/register")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "fullName": "Aarav Sharma",
                          "username": "aarav_sharma",
                          "email": "aarav@example.com",
                          "password": "StrongPassword123",
                          "dateOfBirth": "2000-05-15",
                          "city": "Bengaluru",
                          "confirmAdult18Plus": true,
                          "acceptTerms": true,
                          "acceptPrivacy": true
                        }
                        """)
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.message").value(containsString("Registration successful")));
    }

    @Test
    void loginSetsHttpOnlyAccessAndRefreshCookies() throws Exception {
        UUID userId = UUID.randomUUID();
        AuthUserResponse userDto = new AuthUserResponse(
            userId,
            "aarav@example.com",
            "aarav_sharma",
            "Aarav Sharma",
            "Bengaluru",
            UserStatus.ACTIVE,
            List.of("ROLE_USER"),
            Instant.now()
        );
        when(authService.login(any(), anyString(), any()))
            .thenReturn(new AuthSessionResult(userDto, "jwt-access-token", "opaque-refresh-token"));

        mockMvc.perform(
                post("/api/v1/auth/login")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "identifier": "aarav_sharma",
                          "password": "StrongPassword123"
                        }
                        """)
            )
            .andExpect(status().isOk())
            .andExpect(cookie().value("nmf_access", "jwt-access-token"))
            .andExpect(cookie().value("nmf_refresh", "opaque-refresh-token"))
            .andExpect(cookie().httpOnly("nmf_access", true))
            .andExpect(cookie().httpOnly("nmf_refresh", true))
            .andExpect(jsonPath("$.email").value("aarav@example.com"));
    }

    @Test
    void meRequiresValidAuthenticationCookie() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
            .andExpect(status().isUnauthorized());

        UUID userId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));
        when(authService.getCurrentUser(userId)).thenReturn(
            new AuthUserResponse(
                userId,
                "aarav@example.com",
                "aarav_sharma",
                "Aarav Sharma",
                "Bengaluru",
                UserStatus.ACTIVE,
                List.of("ROLE_USER"),
                Instant.now()
            )
        );

        mockMvc.perform(get("/api/v1/auth/me").cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(userId.toString()))
            .andExpect(jsonPath("$.email").value("aarav@example.com"));
    }

    @Test
    void loginRateLimiterReturnsTooManyRequestsAfterLimit() throws Exception {
        when(authService.login(any(), anyString(), any()))
            .thenThrow(new UnauthorizedException("Invalid email or password"));

        String payload = """
            {
              "identifier": "rate_user",
              "password": "WrongPassword123"
            }
            """;

        for (int i = 0; i < 10; i++) {
            mockMvc.perform(
                    post("/api/v1/auth/login")
                        .with(csrf())
                        .with(req -> {
                            req.setRemoteAddr("10.0.0.99");
                            return req;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload)
                )
                .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(
                post("/api/v1/auth/login")
                    .with(csrf())
                    .with(req -> {
                        req.setRemoteAddr("10.0.0.99");
                        return req;
                    })
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(payload)
            )
            .andExpect(status().isTooManyRequests());
    }
}
