package com.nearmefriends.api.auth;

import java.util.List;

public interface AuthEmailSender {

    /** Sends a 6-digit OTP for email address verification on new account creation. */
    void sendVerificationEmail(String recipientEmail, String fullName, String otpCode);

    /** Sends a 6-digit OTP for the forgot-password step-1 flow. */
    void sendPasswordResetOtpEmail(String recipientEmail, String fullName, String otpCode);

    /** Sends the list of usernames registered to this email address (forgot-username flow). */
    void sendUsernameRecoveryEmail(String recipientEmail, String fullName, List<String> usernames);

    default boolean deliversExternalEmail() {
        return false;
    }
}
