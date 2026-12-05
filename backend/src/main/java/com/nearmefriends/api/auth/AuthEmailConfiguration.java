package com.nearmefriends.api.auth;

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
            return new BrevoAuthEmailSender(brevoApiKey, effectiveFrom, frontendUrl);
        }

        // 2. Resend HTTP API (port 443 — works on Render free tier)
        if (resendApiKey != null && !resendApiKey.isBlank()) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : "Doodle <onboarding@resend.dev>";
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
            return new SmtpAuthEmailSender(mailSender, effectiveFrom, frontendUrl);
        }

        // 4. Dev/test fallback — logs OTP to console
        return new LoggingAuthEmailSender(!autoVerifyInDev);
    }
}
