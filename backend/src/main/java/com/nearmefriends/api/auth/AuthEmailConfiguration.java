package com.nearmefriends.api.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * Selects the active AuthEmailSender deterministically:
 * 1. Brevo HTTP API  — when BREVO_API_KEY is configured (works on Render free tier)
 * 2. Resend HTTP API — when RESEND_API_KEY is configured (works on Render free tier)
 * 3. SMTP            — when Spring JavaMailSender (SPRING_MAIL_HOST) is configured
 * 4. Logging fallback — prints OTP to console in dev mode for testability
 */
@Configuration
public class AuthEmailConfiguration {

    private static final Logger log = LoggerFactory.getLogger(AuthEmailConfiguration.class);

    @Bean
    public AuthEmailSender authEmailSender(
        ObjectProvider<JavaMailSender> javaMailSenderProvider,
        @Value("${app.mail.brevo-api-key:}") String brevoApiKey,
        @Value("${app.mail.resend-api-key:}") String resendApiKey,
        @Value("${app.mail.from:}") String fromAddress,
        @Value("${spring.mail.username:}") String mailUsername,
        @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl,
        @Value("${app.auth.auto-verify-in-dev:false}") boolean autoVerifyInDev
    ) {
        // 1. Brevo HTTP API (port 443 — works on Render free tier)
        if (brevoApiKey != null && !brevoApiKey.isBlank()) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : "Doodle <no-reply@doodle.app>";
            log.info("[Email] Using Brevo HTTP API sender (from={})", effectiveFrom);
            return new BrevoAuthEmailSender(brevoApiKey, effectiveFrom, frontendUrl);
        }

        // 2. Resend HTTP API (port 443 — works on Render free tier)
        if (resendApiKey != null && !resendApiKey.isBlank()) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : "Doodle <onboarding@resend.dev>";
            log.info("[Email] Using Resend HTTP API sender (from={})", effectiveFrom);
            return new ResendAuthEmailSender(resendApiKey, effectiveFrom, frontendUrl);
        }

        // 3. SMTP (blocked on Render free tier — only works locally or on paid plans)
        JavaMailSender mailSender = javaMailSenderProvider.getIfAvailable();
        if (mailSender != null) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : (mailUsername != null && !mailUsername.isBlank()
                    ? mailUsername
                    : "Doodle <no-reply@doodle.app>");
            log.warn("[Email] Using SMTP sender — NOTE: port 587/465 is blocked on Render free tier (from={})", effectiveFrom);
            return new SmtpAuthEmailSender(mailSender, effectiveFrom, frontendUrl);
        }

        // 4. Dev/test fallback — logs OTP to console
        log.warn("[Email] *** NO EMAIL PROVIDER CONFIGURED *** Set BREVO_API_KEY env var to send real emails. brevoApiKey blank={} resendApiKey blank={} smtpHost blank={}",
            (brevoApiKey == null || brevoApiKey.isBlank()),
            (resendApiKey == null || resendApiKey.isBlank()),
            javaMailSenderProvider.getIfAvailable() == null);
        return new LoggingAuthEmailSender(!autoVerifyInDev);
    }
}
