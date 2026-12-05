package com.nearmefriends.api.auth;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Fallback when no SMTP or Resend API key is configured.
 * In dev mode (autoVerifyInDev=false but no mail provider), logs the OTP to console
 * so developers can still test the full flow.
 */
public class LoggingAuthEmailSender implements AuthEmailSender {

    private static final Logger log = LoggerFactory.getLogger(LoggingAuthEmailSender.class);

    private final boolean devMode;

    public LoggingAuthEmailSender(boolean devMode) {
        this.devMode = devMode;
    }

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String otpCode) {
        if (devMode) {
            log.info("[DEV EMAIL] Verification OTP for {} <{}>: {}", fullName, recipientEmail, otpCode);
        } else {
            log.warn("[EMAIL FALLBACK] Verification email NOT sent — no provider configured. domain={}", maskDomain(recipientEmail));
        }
    }

    @Override
    public void sendPasswordResetOtpEmail(String recipientEmail, String fullName, String otpCode) {
        if (devMode) {
            log.info("[DEV EMAIL] Password-reset OTP for {} <{}>: {}", fullName, recipientEmail, otpCode);
        } else {
            log.warn("[EMAIL FALLBACK] Password reset email NOT sent — no provider configured. domain={}", maskDomain(recipientEmail));
        }
    }

    @Override
    public void sendUsernameRecoveryEmail(String recipientEmail, String fullName, List<String> usernames) {
        if (devMode) {
            log.info("[DEV EMAIL] Username recovery for <{}>: {}", recipientEmail, usernames);
        } else {
            log.warn("[EMAIL FALLBACK] Username recovery email NOT sent — no provider configured. domain={}", maskDomain(recipientEmail));
        }
    }

    private String maskDomain(String email) {
        int atIndex = email != null ? email.indexOf('@') : -1;
        return atIndex >= 0 ? email.substring(atIndex + 1) : "unknown";
    }
}
