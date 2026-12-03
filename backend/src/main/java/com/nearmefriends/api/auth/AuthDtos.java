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

        @NotNull(message = "Date of birth is required")
        @Past(message = "Date of birth must be in the past")
        LocalDate dateOfBirth,

        @Size(max = 100, message = "City cannot exceed 100 characters")
        String city,

        @AssertTrue(message = "You must confirm you are at least 18 years old")
        boolean confirmAdult18Plus,

        @AssertTrue(message = "You must accept the Terms of Service")
        boolean acceptTerms,

        @AssertTrue(message = "You must accept the Privacy Policy")
        boolean acceptPrivacy
    ) {
    }

    public record LoginRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Enter a valid email address")
        String email,

        @NotBlank(message = "Password is required")
        String password
    ) {
    }

    public record VerifyEmailRequest(
        @NotBlank(message = "Verification token is required")
        String token
    ) {
    }

    public record ForgotPasswordRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Enter a valid email address")
        String email
    ) {
    }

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

    public record PasswordConfirmRequest(
        @NotBlank(message = "Password confirmation is required")
        String password
    ) {
    }

    public record AuthUserResponse(
        UUID id,
        String email,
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

