package com.nearmefriends.api.auth;

import com.nearmefriends.api.auth.AuthDtos.AuthUserResponse;
import com.nearmefriends.api.auth.AuthDtos.ForgotPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.ForgotUsernameRequest;
import com.nearmefriends.api.auth.AuthDtos.LoginRequest;
import com.nearmefriends.api.auth.AuthDtos.MessageResponse;
import com.nearmefriends.api.auth.AuthDtos.RegisterRequest;
import com.nearmefriends.api.auth.AuthDtos.ResetPasswordRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyEmailRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyResetOtpRequest;
import com.nearmefriends.api.auth.AuthDtos.VerifyResetOtpResponse;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ConflictException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.UnauthorizedException;
import com.nearmefriends.api.common.TransactionAfterCommit;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private static final String POLICY_VERSION = "2026.1";
    private static final LocalDate DEFAULT_DATE_OF_BIRTH = LocalDate.of(2000, 1, 1);
    /** Maximum wrong-OTP attempts before an OTP is invalidated. */
    private static final int MAX_OTP_ATTEMPTS = 5;
    /** TTL for both registration and password-reset OTPs. */
    private static final long OTP_TTL_MINUTES = 15;

    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final EmailVerificationRepository emailVerificationRepository;
    private final PasswordResetOtpRepository passwordResetOtpRepository;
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
        PasswordResetOtpRepository passwordResetOtpRepository,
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
        this.passwordResetOtpRepository = passwordResetOtpRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.consentRepository = consentRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHashService = tokenHashService;
        this.emailSender = emailSender;
        this.authProperties = authProperties;
    }

    // ── Registration ─────────────────────────────────────────────────────────

    @Transactional
    public MessageResponse register(RegisterRequest request, String ipAddress) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);

        // Username must be globally unique; email is now allowed to be shared across multiple accounts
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
            String otp = tokenHashService.generateOtpCode();
            EmailVerification verification = new EmailVerification();
            verification.setUserId(saved.getId());
            verification.setTokenHash(tokenHashService.sha256Hex(otp));
            verification.setExpiresAt(Instant.now().plus(OTP_TTL_MINUTES, ChronoUnit.MINUTES));
            emailVerificationRepository.save(verification);

            // Store OTP details outside transaction scope so user save is committed
            // before we attempt the email call — email failure must not roll back the account
            final String emailAddress = saved.getEmail();
            final String fullName = saved.getFullName();
            final String otpToSend = otp;
            TransactionAfterCommit.run(() -> {
                try {
                    emailSender.sendVerificationEmail(emailAddress, fullName, otpToSend);
                } catch (Exception ex) {
                    log.warn("Verification email could not be delivered to domain={}: {}",
                        maskDomain(emailAddress), ex.getMessage());
                }
            });

            return new MessageResponse("Registration successful. We've sent a 6-digit verification code to your email address.", true);
        }

        return new MessageResponse("Registration successful. Your account is active — you may now sign in.", false);
    }

    // ── Email Verification ────────────────────────────────────────────────────

    @Transactional
    public MessageResponse verifyEmail(VerifyEmailRequest request) {
        String otpHash = tokenHashService.sha256Hex(request.code().trim());
        EmailVerification verification = emailVerificationRepository.findByTokenHash(otpHash)
            .orElseThrow(() -> new BadRequestException("Invalid or expired verification code"));

        Instant now = Instant.now();
        if (verification.getVerifiedAt() != null || verification.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("This verification code has already been used or has expired");
        }

        User user = userRepository.findById(verification.getUserId())
            .orElseThrow(() -> new BadRequestException("Invalid verification code"));

        verification.setVerifiedAt(now);
        emailVerificationRepository.save(verification);

        if (user.getStatus() == UserStatus.PENDING_VERIFICATION) {
            user.setStatus(UserStatus.ACTIVE);
            user.setEmailVerifiedAt(now);
            userRepository.save(user);
        }

        return new MessageResponse("Email verified successfully. You may now sign in.");
    }

    // ── Login ─────────────────────────────────────────────────────────────────

    @Transactional
    public AuthSessionResult login(LoginRequest request, String ipAddress, String userAgent) {
        String normalizedIdentifier = request.identifier().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByUsernameIgnoreCase(normalizedIdentifier)
            .orElseThrow(() -> new UnauthorizedException("Invalid username or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid username or password");
        }

        ensureCanSignIn(user);
        return issueSession(user, UUID.randomUUID(), ipAddress, userAgent);
    }

    // ── Token refresh / logout ────────────────────────────────────────────────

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
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) return;
        String tokenHash = tokenHashService.sha256Hex(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(tokenHash)
            .ifPresent(token -> refreshTokenRepository.revokeFamilyTokens(token.getFamilyId(), Instant.now()));
    }

    // ── Forgot password (3-step OTP flow) ────────────────────────────────────

    /**
     * Step 1 — user supplies their username.
     * We find their email, send a 6-digit OTP. Generic message returned (no email leaked).
     */
    @Transactional
    public MessageResponse forgotPassword(ForgotPasswordRequest request) {
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        userRepository.findByUsernameIgnoreCase(normalizedUsername)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .ifPresent(user -> {
                String otp = tokenHashService.generateOtpCode();
                PasswordResetOtp resetOtp = new PasswordResetOtp();
                resetOtp.setUserId(user.getId());
                resetOtp.setOtpHash(tokenHashService.sha256Hex(otp));
                resetOtp.setExpiresAt(Instant.now().plus(OTP_TTL_MINUTES, ChronoUnit.MINUTES));
                passwordResetOtpRepository.save(resetOtp);
                final String emailAddress = user.getEmail();
                final String fullName = user.getFullName();
                TransactionAfterCommit.run(() -> {
                    try {
                        emailSender.sendPasswordResetOtpEmail(emailAddress, fullName, otp);
                    } catch (Exception ex) {
                        log.warn("Password reset email could not be delivered to domain={}: {}",
                            maskDomain(emailAddress), ex.getMessage());
                    }
                });
            });

        return new MessageResponse(
            "If an account with that username exists, a 6-digit reset code has been sent to its registered email."
        );
    }

    /**
     * Step 2 — user submits their username + the 6-digit OTP from their email.
     * Returns a strong single-use reset token for step 3.
     */
    @Transactional
    public VerifyResetOtpResponse verifyResetOtp(VerifyResetOtpRequest request) {
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByUsernameIgnoreCase(normalizedUsername)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new BadRequestException("Invalid username or code"));

        String otpHash = tokenHashService.sha256Hex(request.code().trim());
        PasswordResetOtp otp = passwordResetOtpRepository.findByOtpHash(otpHash)
            .orElseThrow(() -> new BadRequestException("Invalid or expired reset code"));

        Instant now = Instant.now();

        // Wrong OTP for this user (hash matched but user_id differs — extremely unlikely, treat as invalid)
        if (!otp.getUserId().equals(user.getId())) {
            throw new BadRequestException("Invalid or expired reset code");
        }

        if (otp.getUsedAt() != null) {
            throw new BadRequestException("This reset code has already been used");
        }
        if (otp.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("This reset code has expired. Please request a new one.");
        }
        if (otp.getAttemptCount() >= MAX_OTP_ATTEMPTS) {
            throw new BadRequestException("Too many incorrect attempts. Please request a new reset code.");
        }

        // Mark OTP as used
        otp.setUsedAt(now);
        passwordResetOtpRepository.save(otp);

        // Issue a full-strength single-use reset token for step 3
        String rawResetToken = tokenHashService.generateOpaqueToken();
        PasswordResetToken resetToken = new PasswordResetToken();
        resetToken.setUserId(user.getId());
        resetToken.setTokenHash(tokenHashService.sha256Hex(rawResetToken));
        // Reset token is valid for 10 minutes once OTP is verified
        resetToken.setExpiresAt(now.plus(10, ChronoUnit.MINUTES));
        passwordResetTokenRepository.save(resetToken);

        return new VerifyResetOtpResponse(rawResetToken, "Code verified. You may now set a new password.");
    }

    /**
     * Step 3 — user submits the strong reset token + new password.
     */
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
        return new MessageResponse("Password has been reset successfully. Please sign in with your new password.");
    }

    // ── Forgot username ───────────────────────────────────────────────────────

    /**
     * User supplies their email address.
     * All active usernames registered to that email are sent in one email.
     */
    @Transactional
    public MessageResponse forgotUsername(ForgotUsernameRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        List<User> users = userRepository.findAllByEmailIgnoreCase(normalizedEmail)
            .stream()
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .toList();

        if (!users.isEmpty()) {
            List<String> usernames = users.stream().map(User::getUsername).toList();
            String fullName = users.get(0).getFullName();
            TransactionAfterCommit.run(() -> {
                try {
                    emailSender.sendUsernameRecoveryEmail(normalizedEmail, fullName, usernames);
                } catch (Exception ex) {
                    log.warn("Username recovery email could not be delivered to domain={}: {}",
                        maskDomain(normalizedEmail), ex.getMessage());
                }
            });
        }

        return new MessageResponse(
            "If any active accounts are registered to that email, their usernames have been sent."
        );
    }

    // ── Current user & account management ────────────────────────────────────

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

    // ── Private helpers ───────────────────────────────────────────────────────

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
            case PENDING_VERIFICATION ->
                throw new ForbiddenException("Please verify your email before signing in");
            case SUSPENDED, BANNED, DELETED ->
                throw new ForbiddenException("This account is not permitted to sign in");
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
        refreshToken.setUserAgent(userAgent != null && userAgent.length() > 512
            ? userAgent.substring(0, 512) : userAgent);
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

    private static String maskDomain(String email) {
        int at = email != null ? email.indexOf('@') : -1;
        return at >= 0 ? email.substring(at + 1) : "unknown";
    }
}
