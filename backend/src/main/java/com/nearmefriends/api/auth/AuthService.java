package com.nearmefriends.api.auth;

import com.nearmefriends.api.auth.AuthDtos.AuthUserResponse;
import com.nearmefriends.api.auth.AuthDtos.ForgotPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.LoginRequest;
import com.nearmefriends.api.auth.AuthDtos.MessageResponse;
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
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class AuthService {

    private static final String POLICY_VERSION = "2026.1";
    private static final LocalDate DEFAULT_DATE_OF_BIRTH = LocalDate.of(2000, 1, 1);

    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final EmailVerificationRepository emailVerificationRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final ConsentRepository consentRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final AuthEmailSender emailSender;
    private final AuthProperties authProperties;

    public record AuthSessionResult(
        AuthUserResponse user,
        String accessToken,
        String refreshToken
    ) {
    }

    public AuthService(
        UserRepository userRepository,
        UserRoleRepository userRoleRepository,
        RefreshTokenRepository refreshTokenRepository,
        EmailVerificationRepository emailVerificationRepository,
        PasswordResetTokenRepository passwordResetTokenRepository,
        ConsentRepository consentRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService,
        TokenHashService tokenHashService,
        AuthEmailSender emailSender,
        AuthProperties authProperties
    ) {
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.emailVerificationRepository = emailVerificationRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.consentRepository = consentRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHashService = tokenHashService;
        this.emailSender = emailSender;
        this.authProperties = authProperties;
    }

    @Transactional
    public MessageResponse register(RegisterRequest request, String ipAddress) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists");
        }

        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new ConflictException("Username '" + request.username().trim() + "' is already taken. Please choose another.");
        }

        User user = new User();
        user.setEmail(normalizedEmail);
        user.setUsername(normalizedUsername);
        user.setFullName(request.fullName().trim());
        user.setCity(request.city() != null && !request.city().isBlank() ? request.city().trim() : null);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setDateOfBirth(request.dateOfBirth() != null ? request.dateOfBirth() : DEFAULT_DATE_OF_BIRTH);

        if (authProperties.autoVerifyInDev()) {
            user.setStatus(UserStatus.ACTIVE);
            user.setEmailVerifiedAt(Instant.now());
        } else {
            user.setStatus(UserStatus.PENDING_VERIFICATION);
        }

        User saved = userRepository.save(user);

        UserRole role = new UserRole();
        role.setUserId(saved.getId());
        role.setRole(RoleName.ROLE_USER);
        userRoleRepository.save(role);

        saveConsent(saved.getId(), "TERMS", ipAddress);
        saveConsent(saved.getId(), "PRIVACY_POLICY", ipAddress);
        if (Boolean.TRUE.equals(request.confirmAdult18Plus())) {
            saveConsent(saved.getId(), "AGE_18_PLUS", ipAddress);
        }

        if (!authProperties.autoVerifyInDev()) {
            String rawToken = tokenHashService.generateOpaqueToken();
            EmailVerification verification = new EmailVerification();
            verification.setUserId(saved.getId());
            verification.setTokenHash(tokenHashService.sha256Hex(rawToken));
            verification.setExpiresAt(Instant.now().plus(24, ChronoUnit.HOURS));
            emailVerificationRepository.save(verification);
            emailSender.sendVerificationEmail(saved.getEmail(), saved.getFullName(), rawToken);
            return new MessageResponse("Registration successful. Please verify your email before logging in.", true);
        }

        return new MessageResponse("Registration successful. Your account is active — you may now sign in.", false);
    }

    @Transactional
    public MessageResponse verifyEmail(VerifyEmailRequest request) {
        String tokenHash = tokenHashService.sha256Hex(request.token().trim());
        EmailVerification verification = emailVerificationRepository.findByTokenHash(tokenHash)
            .orElseThrow(() -> new BadRequestException("Invalid or expired verification token"));

        Instant now = Instant.now();
        if (verification.getVerifiedAt() != null || verification.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("Invalid or expired verification token");
        }

        User user = userRepository.findById(verification.getUserId())
            .orElseThrow(() -> new BadRequestException("Invalid verification token"));

        verification.setVerifiedAt(now);
        emailVerificationRepository.save(verification);

        if (user.getStatus() == UserStatus.PENDING_VERIFICATION) {
            user.setStatus(UserStatus.ACTIVE);
            user.setEmailVerifiedAt(now);
            userRepository.save(user);
        }

        return new MessageResponse("Email verified successfully. You may now sign in.");
    }

    @Transactional
    public AuthSessionResult login(LoginRequest request, String ipAddress, String userAgent) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
            .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid email or password");
        }

        ensureCanSignIn(user);
        return issueSession(user, UUID.randomUUID(), ipAddress, userAgent);
    }

    @Transactional
    public AuthSessionResult refresh(String rawRefreshToken, String ipAddress, String userAgent) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new UnauthorizedException("Refresh token missing");
        }

        String tokenHash = tokenHashService.sha256Hex(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
            .orElseThrow(() -> new UnauthorizedException("Invalid refresh token"));

        Instant now = Instant.now();
        if (existing.getRevokedAt() != null) {
            // Token reuse detected: revoke the entire token family immediately.
            refreshTokenRepository.revokeFamilyTokens(existing.getFamilyId(), now);
            throw new UnauthorizedException("Session revoked due to token reuse");
        }

        if (existing.getExpiresAt().isBefore(now)) {
            throw new UnauthorizedException("Refresh token expired");
        }

        User user = userRepository.findById(existing.getUserId())
            .orElseThrow(() -> new UnauthorizedException("Account no longer available"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Account is not active");
        }

        existing.setRevokedAt(now);
        refreshTokenRepository.save(existing);

        return issueSession(user, existing.getFamilyId(), ipAddress, userAgent);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String tokenHash = tokenHashService.sha256Hex(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(tokenHash)
            .ifPresent(token -> refreshTokenRepository.revokeFamilyTokens(token.getFamilyId(), Instant.now()));
    }

    @Transactional
    public MessageResponse forgotPassword(ForgotPasswordRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        userRepository.findByEmailIgnoreCase(normalizedEmail)
            .filter(user -> user.getStatus() == UserStatus.ACTIVE)
            .ifPresent(user -> {
                String rawToken = tokenHashService.generateOpaqueToken();
                PasswordResetToken resetToken = new PasswordResetToken();
                resetToken.setUserId(user.getId());
                resetToken.setTokenHash(tokenHashService.sha256Hex(rawToken));
                resetToken.setExpiresAt(Instant.now().plus(30, ChronoUnit.MINUTES));
                passwordResetTokenRepository.save(resetToken);
                emailSender.sendPasswordResetEmail(user.getEmail(), user.getFullName(), rawToken);
            });

        return new MessageResponse("If an eligible account exists, password reset instructions have been sent.");
    }

    @Transactional
    public MessageResponse resetPassword(ResetPasswordRequest request) {
        String tokenHash = tokenHashService.sha256Hex(request.token().trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(tokenHash)
            .orElseThrow(() -> new BadRequestException("Invalid or expired password reset token"));

        Instant now = Instant.now();
        if (resetToken.getUsedAt() != null || resetToken.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("Invalid or expired password reset token");
        }

        User user = userRepository.findById(resetToken.getUserId())
            .orElseThrow(() -> new BadRequestException("Invalid password reset token"));

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        resetToken.setUsedAt(now);
        passwordResetTokenRepository.save(resetToken);

        refreshTokenRepository.revokeAllUserTokens(user.getId(), now);
        return new MessageResponse("Password has been reset successfully. Please log in again.");
    }

    @Transactional(readOnly = true)
    public AuthUserResponse getCurrentUser(UUID userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new UnauthorizedException("User account not found"));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ForbiddenException("Account is not active");
        }
        return toAuthUserResponse(user, loadRoles(userId));
    }

    @Transactional
    public MessageResponse deactivateAccount(UUID userId, String password) {
        User user = verifyPasswordForAccountAction(userId, password);
        user.setStatus(UserStatus.DEACTIVATED);
        userRepository.save(user);
        refreshTokenRepository.revokeAllUserTokens(userId, Instant.now());
        return new MessageResponse("Account deactivated.");
    }

    @Transactional
    public MessageResponse deleteAccount(UUID userId, String password) {
        User user = verifyPasswordForAccountAction(userId, password);
        Instant now = Instant.now();
        user.setStatus(UserStatus.DELETED);
        user.setDeletedAt(now);
        user.setEmail("deleted-" + userId + "@deleted.local");
        user.setFullName("Deleted User");
        user.setCity(null);
        userRepository.save(user);
        refreshTokenRepository.revokeAllUserTokens(userId, now);
        return new MessageResponse("Account deleted.");
    }

    private User verifyPasswordForAccountAction(UUID userId, String password) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new UnauthorizedException("User account not found"));
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new UnauthorizedException("Password confirmation failed");
        }
        return user;
    }

    private void ensureCanSignIn(User user) {
        switch (user.getStatus()) {
            case ACTIVE -> { }
            case DEACTIVATED -> {
                user.setStatus(UserStatus.ACTIVE);
                userRepository.save(user);
            }
            case PENDING_VERIFICATION -> throw new ForbiddenException("Please verify your email before logging in");
            case SUSPENDED, BANNED, DELETED -> throw new ForbiddenException("This account is not permitted to sign in");
        }
    }

    private AuthSessionResult issueSession(User user, UUID familyId, String ipAddress, String userAgent) {
        List<String> roles = loadRoles(user.getId());
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getEmail(), roles);
        String rawRefreshToken = tokenHashService.generateOpaqueToken();

        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUserId(user.getId());
        refreshToken.setTokenHash(tokenHashService.sha256Hex(rawRefreshToken));
        refreshToken.setFamilyId(familyId);
        refreshToken.setExpiresAt(Instant.now().plus(authProperties.refreshTokenTtlDays(), ChronoUnit.DAYS));
        refreshToken.setIpAddress(ipAddress);
        refreshToken.setUserAgent(userAgent != null && userAgent.length() > 512 ? userAgent.substring(0, 512) : userAgent);
        refreshTokenRepository.save(refreshToken);

        return new AuthSessionResult(toAuthUserResponse(user, roles), accessToken, rawRefreshToken);
    }

    private List<String> loadRoles(UUID userId) {
        return userRoleRepository.findByUserId(userId).stream()
            .map(ur -> ur.getRole().name())
            .toList();
    }

    private void saveConsent(UUID userId, String consentType, String ipAddress) {
        Consent consent = new Consent();
        consent.setUserId(userId);
        consent.setConsentType(consentType);
        consent.setPolicyVersion(POLICY_VERSION);
        consent.setGranted(true);
        consent.setIpAddress(ipAddress);
        consentRepository.save(consent);
    }

    private AuthUserResponse toAuthUserResponse(User user, List<String> roles) {
        return new AuthUserResponse(
            user.getId(),
            user.getEmail(),
            user.getUsername(),
            user.getFullName(),
            user.getCity(),
            user.getStatus(),
            roles,
            user.getEmailVerifiedAt()
        );
    }
}

