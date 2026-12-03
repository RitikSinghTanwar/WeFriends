package com.nearmefriends.api.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Fallback email sender until an SMTP/email provider is configured.
 * Intentionally never logs raw verification or reset tokens.
 */
@Component
@ConditionalOnMissingBean(JavaMailSender.class)
public class LoggingAuthEmailSender implements AuthEmailSender {

    private static final Logger log = LoggerFactory.getLogger(LoggingAuthEmailSender.class);

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String rawToken) {
        log.info("Verification email queued for domain={}", maskDomain(recipientEmail));
    }

    @Override
    public void sendPasswordResetEmail(String recipientEmail, String fullName, String rawToken) {
        log.info("Password reset email queued for domain={}", maskDomain(recipientEmail));
    }

    private String maskDomain(String email) {
        int atIndex = email != null ? email.indexOf('@') : -1;
        return atIndex >= 0 ? email.substring(atIndex + 1) : "unknown";
    }
}

