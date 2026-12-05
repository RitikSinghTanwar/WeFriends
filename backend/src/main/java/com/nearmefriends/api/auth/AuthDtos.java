package com.nearmefriends.api.auth;

import com.nearmefriends.api.user.UserStatus;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
        @NotBlank(message = "Full name is required")
        @Size(min = 2, max = 100, message = "Full name must be between 2 and 100 characters")
        String fullName,

        @NotBlank(message = "Username is required")
        @Size(min = 3, max = 30, message = "Username must be between 3 and 30 characters")
        @Pattern(
            regexp = "^[a-zA-Z0-9_]+$",
            message = "Username may only contain letters, numbers, and underscores"
        )
        String username,

        @NotBlank(message = "Email is required")
        @Email(message = "Enter a valid email address")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 10, max = 128, message = "Password must be at least 10 characters")
        @Pattern(
            regexp = "^(?=.*[A-Z])(?=.*[a-z])(?=.*\\d).+$",
            message = "Password must include uppercase, lowercase, and a number"
        )
        String password,

        @Past(message = "Date of birth must be in the past")
        LocalDate dateOfBirth,

        @Size(max = 100, message = "City cannot exceed 100 characters")
        String city,

        Boolean confirmAdult18Plus,

        @AssertTrue(message = "You must accept the Terms of Service")
        boolean acceptTerms,

        @AssertTrue(message = "You must accept the Privacy Policy")
        boolean acceptPrivacy
    ) {
    }

    /** Login uses username, not email. */
    public record LoginRequest(
        @NotBlank(message = "Username is required")
        String identifier,

        @NotBlank(message = "Password is required")
        String password
    ) {
    }

    /** Email verification via 6-digit OTP sent on registration. */
    public record VerifyEmailRequest(
        @NotBlank(message = "Verification code is required")
        @Pattern(regexp = "^\\d{6}$", message = "Enter the 6-digit code from your email")
        String code
    ) {
    }

    /**
     * Step 1 of forgot-password: user supplies their username.
     * Backend finds the account and emails a 6-digit OTP to the registered address.
     */
    public record ForgotPasswordRequest(
        @NotBlank(message = "Username is required")
        @Size(min = 3, max = 30, message = "Username must be between 3 and 30 characters")
        String username
    ) {
    }

    /**
     * Step 2 of forgot-password: user submits the 6-digit OTP received by email.
     * Returns a short-lived reset token to use in step 3.
     */
    public record VerifyResetOtpRequest(
        @NotBlank(message = "Username is required")
        String username,

        @NotBlank(message = "OTP code is required")
        @Pattern(regexp = "^\\d{6}$", message = "Enter the 6-digit code from your email")
        String code
    ) {
    }

    /** Returned after a successful OTP verification — carries the strong reset token for step 3. */
    public record VerifyResetOtpResponse(String resetToken, String message) {
    }

    /**
     * Step 3 of forgot-password: user supplies the reset token from step 2 and their new password.
     */
    public record ResetPasswordRequest(
        @NotBlank(message = "Reset token is required")
        String token,

        @NotBlank(message = "New password is required")
        @Size(min = 10, max = 128, message = "Password must be at least 10 characters")
        @Pattern(
            regexp = "^(?=.*[A-Z])(?=.*[a-z])(?=.*\\d).+$",
            message = "Password must include uppercase, lowercase, and a number"
        )
        String newPassword
    ) {
    }

    /**
     * Forgot username: user supplies their email address.
     * Backend sends all usernames registered to that email.
     */
    public record ForgotUsernameRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Enter a valid email address")
        String email
    ) {
    }

    public record PasswordConfirmRequest(
        @NotBlank(message = "Password confirmation is required")
        String password
    ) {
    }

    public record AuthUserResponse(
        UUID id,
        String email,
        String username,
        String fullName,
        String city,
        UserStatus status,
        List<String> roles,
        Instant emailVerifiedAt
    ) {
    }

    public record MessageResponse(String message, Boolean requiresVerification) {
        public MessageResponse(String message) {
            this(message, null);
        }
    }
}
