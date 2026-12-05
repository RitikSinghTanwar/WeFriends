package com.nearmefriends.api.auth;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * Selects the active AuthEmailSender deterministically:
 * 1. HTTPS Resend API when RESEND_API_KEY is configured
 * 2. SMTP when Spring JavaMailSender (SPRING_MAIL_HOST) is configured
 * 3. Logging fallback (prints OTP to console in dev mode for testability)
 */
@Configuration
public class AuthEmailConfiguration {

    @Bean
    public AuthEmailSender authEmailSender(
        ObjectProvider<JavaMailSender> javaMailSenderProvider,
        @Value("${app.mail.resend-api-key:}") String resendApiKey,
        @Value("${app.mail.from:}") String fromAddress,
        @Value("${spring.mail.username:}") String mailUsername,
        @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl,
        @Value("${app.auth.auto-verify-in-dev:false}") boolean autoVerifyInDev
    ) {
        if (resendApiKey != null && !resendApiKey.isBlank()) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : "Doodle <no-reply@doodle.app>";
            return new ResendAuthEmailSender(resendApiKey, effectiveFrom, frontendUrl);
        }

        JavaMailSender mailSender = javaMailSenderProvider.getIfAvailable();
        if (mailSender != null) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : (mailUsername != null && !mailUsername.isBlank() ? mailUsername : "Doodle <no-reply@doodle.app>");
            return new SmtpAuthEmailSender(mailSender, effectiveFrom, frontendUrl);
        }

        // Dev/test fallback: logs OTP to console so the flow is fully testable without mail config
        return new LoggingAuthEmailSender(!autoVerifyInDev);
    }
}
