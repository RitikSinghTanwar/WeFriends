package com.nearmefriends.api.auth;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.ObjectMapper;

/**
 * HTTPS Resend email sender (port 443) for environments like Render Free Tier where outbound SMTP is blocked.
 * Activated via AuthEmailConfiguration when app.mail.resend-api-key (RESEND_API_KEY) is non-blank.
 */
public class ResendAuthEmailSender implements AuthEmailSender {

    private static final Logger log = LoggerFactory.getLogger(ResendAuthEmailSender.class);
    private static final URI RESEND_EMAILS_URI = URI.create("https://api.resend.com/emails");

    private final String apiKey;
    private final String fromAddress;
    private final String frontendUrl;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public ResendAuthEmailSender(
        String apiKey,
        String fromAddress,
        String frontendUrl
    ) {
        this.apiKey = apiKey.trim();
        this.fromAddress = (fromAddress == null || fromAddress.isBlank())
            ? "Near Me Friends <onboarding@resend.dev>"
            : fromAddress.trim();
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/$", "") : "http://localhost:3000";
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
        this.objectMapper = new ObjectMapper();
    }

    @Override
    public boolean deliversExternalEmail() {
        return true;
    }

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String rawToken) {
        String encodedToken = URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        String body = "Hi " + fullName + ",\n\n"
            + "Your verification code is:\n" + rawToken + "\n\n"
            + "Verify your account at: " + frontendUrl + "/verify-email?token=" + encodedToken + "\n\n"
            + "This code expires in 24 hours.";
        sendViaResend(recipientEmail, "Verify your Near Me Friends account", body);
    }

    @Override
    public void sendPasswordResetEmail(String recipientEmail, String fullName, String rawToken) {
        String encodedToken = URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        String body = "Hi " + fullName + ",\n\n"
            + "Your password reset code is:\n" + rawToken + "\n\n"
            + "Reset your password at: " + frontendUrl + "/reset-password?token=" + encodedToken + "\n\n"
            + "If you didn't request this, you can ignore this email.";
        sendViaResend(recipientEmail, "Reset your Near Me Friends password", body);
    }

    private void sendViaResend(String to, String subject, String text) {
        try {
            String json = objectMapper.writeValueAsString(Map.of(
                "from", fromAddress,
                "to", List.of(to),
                "subject", subject,
                "text", text
            ));
            HttpRequest request = HttpRequest.newBuilder(RESEND_EMAILS_URI)
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 400) {
                log.warn("Resend API returned status {} while sending email: {}", response.statusCode(), response.body());
                throw new IllegalStateException("Failed to deliver email via Resend API");
            }
        } catch (IOException | InterruptedException ex) {
            if (ex instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new IllegalStateException("Failed to call Resend API", ex);
        }
    }
}
