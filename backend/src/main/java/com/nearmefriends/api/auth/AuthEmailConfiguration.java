package com.nearmefriends.api.auth;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * Selects the active AuthEmailSender deterministically without component-scan ordering races:
 * 1. HTTPS Resend API when RESEND_API_KEY (app.mail.resend-api-key) is configured
 * 2. SMTP when Spring JavaMailSender (SPRING_MAIL_HOST) is configured
 * 3. No-op LoggingAuthEmailSender fallback
 */
@Configuration
public class AuthEmailConfiguration {

    @Bean
    public AuthEmailSender authEmailSender(
        ObjectProvider<JavaMailSender> javaMailSenderProvider,
        @Value("${app.mail.resend-api-key:}") String resendApiKey,
        @Value("${app.mail.from:}") String fromAddress,
        @Value("${spring.mail.username:}") String mailUsername,
        @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl
    ) {
        if (resendApiKey != null && !resendApiKey.isBlank()) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : "Near Me Friends <onboarding@resend.dev>";
            return new ResendAuthEmailSender(resendApiKey, effectiveFrom, frontendUrl);
        }

        JavaMailSender mailSender = javaMailSenderProvider.getIfAvailable();
        if (mailSender != null) {
            String effectiveFrom = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress
                : mailUsername;
            return new SmtpAuthEmailSender(mailSender, effectiveFrom, frontendUrl);
        }

        return new LoggingAuthEmailSender();
    }
}
