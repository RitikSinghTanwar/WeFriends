package com.nearmefriends.api.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.auth.AuthDtos.ForgotPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.LoginRequest;
import com.nearmefriends.api.auth.AuthDtos.RegisterRequest;
import com.nearmefriends.api.auth.AuthDtos.ResetPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyEmailRequest;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ConflictException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.UnauthorizedException;
import com.nearmefriends.api.config.AuthProperties;
import com.nearmefriends.api.security.JwtService;
import com.nearmefriends.api.security.TokenHashService;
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
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private UserRoleRepository userRoleRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private EmailVerificationRepository emailVerificationRepository;
    @Mock private PasswordResetOtpRepository passwordResetOtpRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private ConsentRepository consentRepository;
    @Mock private AuthEmailSender emailSender;

    private PasswordEncoder passwordEncoder;
    private TokenHashService tokenHashService;
    private JwtService jwtService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        tokenHashService = new TokenHashService();
        AuthProperties props = new AuthProperties(
            "test-secret-key-for-unit-tests-must-exceed-32-bytes-1234567890",
            15, 7, false, false
        );
        jwtService = new JwtService(props, new MockEnvironment());
        try {
            var init = JwtService.class.getDeclaredMethod("init");
            init.setAccessible(true);
            init.invoke(jwtService);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }

        authService = new AuthService(
            userRepository, userRoleRepository, refreshTokenRepository,
            emailVerificationRepository, passwordResetOtpRepository,
            passwordResetTokenRepository, consentRepository,
            passwordEncoder, jwtService, tokenHashService, emailSender, props
        );
    }

    @Test
    void registerDefaultsDateOfBirthWhenOmitted() {
        UUID userId = UUID.randomUUID();
        when(userRepository.existsByUsernameIgnoreCase("aarav_sharma")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(userId);
            return u;
        });

        authService.register(new RegisterRequest(
            "Aarav Sharma", "aarav_sharma", "aarav@example.com",
            "StrongPass123", null, "Bengaluru", false, true, true
        ), "127.0.0.1");

        ArgumentCaptor<User> cap = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(cap.capture());
        assertEquals(LocalDate.of(2000, 1, 1), cap.getValue().getDateOfBirth());
        verify(consentRepository, times(2)).save(any(Consent.class));
    }

    @Test
    void registerRejectsDuplicateUsername() {
        when(userRepository.existsByUsernameIgnoreCase("aarav_sharma")).thenReturn(true);
        assertThrows(ConflictException.class,
            () -> authService.register(validRegisterRequest(), "127.0.0.1"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerHashesPasswordAndSendsOtp() {
        UUID userId = UUID.randomUUID();
        when(userRepository.existsByUsernameIgnoreCase("aarav_sharma")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(userId);
            return u;
        });

        var response = authService.register(validRegisterRequest(), "127.0.0.1");
        assertEquals(Boolean.TRUE, response.requiresVerification());

        ArgumentCaptor<User> userCap = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCap.capture());
        assertNotEquals("StrongPass123", userCap.getValue().getPasswordHash());
        assertEquals(UserStatus.PENDING_VERIFICATION, userCap.getValue().getStatus());

        // OTP is 6-digit numeric code
        ArgumentCaptor<String> otpCap = ArgumentCaptor.forClass(String.class);
        verify(emailSender).sendVerificationEmail(eq("aarav@example.com"), eq("Aarav Sharma"), otpCap.capture());
        assertEquals(6, otpCap.getValue().length());
        otpCap.getValue().chars().forEach(c -> assertTrue(Character.isDigit(c)));
    }

    @Test
    void verifyEmailActivatesUser() {
        UUID userId = UUID.randomUUID();
        String otp = "382910";
        EmailVerification verification = new EmailVerification();
        verification.setUserId(userId);
        verification.setTokenHash(tokenHashService.sha256Hex(otp));
        verification.setExpiresAt(Instant.now().plus(1, ChronoUnit.HOURS));

        User user = activeUser(userId);
        user.setStatus(UserStatus.PENDING_VERIFICATION);
        user.setEmailVerifiedAt(null);

        when(emailVerificationRepository.findByTokenHash(verification.getTokenHash()))
            .thenReturn(Optional.of(verification));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        authService.verifyEmail(new VerifyEmailRequest(otp));

        assertEquals(UserStatus.ACTIVE, user.getStatus());
        assertNotNull(user.getEmailVerifiedAt());
    }

    @Test
    void loginByUsernameRejectsBadPasswordAndUnverifiedAccount() {
        UUID userId = UUID.randomUUID();
        User pending = activeUser(userId);
        pending.setStatus(UserStatus.PENDING_VERIFICATION);

        when(userRepository.findByUsernameIgnoreCase("aarav_sharma")).thenReturn(Optional.of(pending));

        assertThrows(UnauthorizedException.class,
            () -> authService.login(new LoginRequest("aarav_sharma", "WrongPass99"), "127.0.0.1", "JUnit"));
        assertThrows(ForbiddenException.class,
            () -> authService.login(new LoginRequest("aarav_sharma", "StrongPass123"), "127.0.0.1", "JUnit"));
    }

    @Test
    void loginByUsernameIssuesSessionForActiveUser() {
        UUID userId = UUID.randomUUID();
        User user = activeUser(userId);
        UserRole role = new UserRole();
        role.setUserId(userId);
        role.setRole(RoleName.ROLE_USER);

        when(userRepository.findByUsernameIgnoreCase("aarav_sharma")).thenReturn(Optional.of(user));
        when(userRoleRepository.findByUserId(userId)).thenReturn(List.of(role));

        var session = authService.login(new LoginRequest("aarav_sharma", "StrongPass123"), "127.0.0.1", "JUnit");
        assertNotNull(session.accessToken());
        assertNotNull(session.refreshToken());
        assertEquals(List.of("ROLE_USER"), session.user().roles());
    }

    @Test
    void refreshRevokesEntireFamilyOnReusedToken() {
        UUID userId = UUID.randomUUID();
        UUID familyId = UUID.randomUUID();
        String rawToken = "reused-refresh-token";

        RefreshToken revoked = new RefreshToken();
        revoked.setUserId(userId);
        revoked.setFamilyId(familyId);
        revoked.setTokenHash(tokenHashService.sha256Hex(rawToken));
        revoked.setExpiresAt(Instant.now().plus(1, ChronoUnit.DAYS));
        revoked.setRevokedAt(Instant.now().minusSeconds(60));

        when(refreshTokenRepository.findByTokenHash(revoked.getTokenHash())).thenReturn(Optional.of(revoked));

        assertThrows(UnauthorizedException.class,
            () -> authService.refresh(rawToken, "127.0.0.1", "JUnit"));
        verify(refreshTokenRepository).revokeFamilyTokens(eq(familyId), any(Instant.class));
    }

    @Test
    void forgotPasswordReturnsGenericMessageWithoutEnumerating() {
        when(userRepository.findByUsernameIgnoreCase("unknown_user")).thenReturn(Optional.empty());

        var response = authService.forgotPassword(new ForgotPasswordRequest("unknown_user"));
        assertNotNull(response.message());
        verify(emailSender, never()).sendPasswordResetOtpEmail(any(), any(), any());
    }

    @Test
    void forgotPasswordSendsOtpForKnownUsername() {
        UUID userId = UUID.randomUUID();
        User user = activeUser(userId);
        when(userRepository.findByUsernameIgnoreCase("aarav_sharma")).thenReturn(Optional.of(user));

        authService.forgotPassword(new ForgotPasswordRequest("aarav_sharma"));

        ArgumentCaptor<String> otpCap = ArgumentCaptor.forClass(String.class);
        verify(emailSender).sendPasswordResetOtpEmail(eq("aarav@example.com"), eq("Aarav Sharma"), otpCap.capture());
        assertEquals(6, otpCap.getValue().length());
    }

    @Test
    void resetPasswordUpdatesHashAndRevokesAllTokens() {
        UUID userId = UUID.randomUUID();
        String rawReset = "reset-secret-token";
        PasswordResetToken resetToken = new PasswordResetToken();
        resetToken.setUserId(userId);
        resetToken.setTokenHash(tokenHashService.sha256Hex(rawReset));
        resetToken.setExpiresAt(Instant.now().plus(10, ChronoUnit.MINUTES));

        User user = activeUser(userId);
        String oldHash = user.getPasswordHash();

        when(passwordResetTokenRepository.findByTokenHash(resetToken.getTokenHash()))
            .thenReturn(Optional.of(resetToken));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        authService.resetPassword(new ResetPasswordRequest(rawReset, "NewStrongPass99"));

        assertNotEquals(oldHash, user.getPasswordHash());
        assertNotNull(resetToken.getUsedAt());
        verify(refreshTokenRepository).revokeAllUserTokens(eq(userId), any(Instant.class));
    }

    @Test
    void deleteAccountAnonymizesPiiAndRevokesTokens() {
        UUID userId = UUID.randomUUID();
        User user = activeUser(userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        authService.deleteAccount(userId, "StrongPass123");

        assertEquals(UserStatus.DELETED, user.getStatus());
        assertEquals("deleted-" + userId + "@deleted.local", user.getEmail());
        verify(refreshTokenRepository).revokeAllUserTokens(eq(userId), any(Instant.class));
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private static void assertTrue(boolean condition) {
        if (!condition) throw new AssertionError("Expected true");
    }

    private RegisterRequest validRegisterRequest() {
        return new RegisterRequest(
            "Aarav Sharma", "aarav_sharma", "aarav@example.com",
            "StrongPass123", LocalDate.now().minusYears(24),
            "Bengaluru", true, true, true
        );
    }

    private User activeUser(UUID userId) {
        User user = new User();
        user.setId(userId);
        user.setEmail("aarav@example.com");
        user.setUsername("aarav_sharma");
        user.setFullName("Aarav Sharma");
        user.setCity("Bengaluru");
        user.setPasswordHash(passwordEncoder.encode("StrongPass123"));
        user.setDateOfBirth(LocalDate.now().minusYears(24));
        user.setStatus(UserStatus.ACTIVE);
        user.setEmailVerifiedAt(Instant.now());
        return user;
    }
}
