package com.nearmefriends.api.auth;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.ObjectMapper;

/**
 * HTTPS Resend email sender (port 443) for environments where outbound SMTP is blocked (e.g. Render free tier).
 * Activated via AuthEmailConfiguration when RESEND_API_KEY is non-blank.
 * All messages are sent from a do-not-reply address.
 */
public class ResendAuthEmailSender implements AuthEmailSender {

    private static final Logger log = LoggerFactory.getLogger(ResendAuthEmailSender.class);
    private static final URI RESEND_EMAILS_URI = URI.create("https://api.resend.com/emails");

    private final String apiKey;
    private final String fromAddress;
    private final String frontendUrl;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public ResendAuthEmailSender(String apiKey, String fromAddress, String frontendUrl) {
        this.apiKey = apiKey.trim();
        this.fromAddress = (fromAddress == null || fromAddress.isBlank())
            ? "Doodle <no-reply@doodle.app>"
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
    public void sendVerificationEmail(String recipientEmail, String fullName, String otpCode) {
        sendViaResend(recipientEmail, "Your Doodle verification code", buildVerificationBody(fullName, otpCode));
    }

    @Override
    public void sendPasswordResetOtpEmail(String recipientEmail, String fullName, String otpCode) {
        sendViaResend(recipientEmail, "Your Doodle password reset code", buildPasswordResetBody(fullName, otpCode));
    }

    @Override
    public void sendUsernameRecoveryEmail(String recipientEmail, String fullName, List<String> usernames) {
        sendViaResend(recipientEmail, "Your Doodle username(s)", buildUsernameRecoveryBody(fullName, usernames));
    }

    // ── email body builders ──────────────────────────────────────────────────

    private String buildVerificationBody(String fullName, String otpCode) {
        return "Hi " + fullName + ",\n\n"
            + "Your Doodle verification code is:\n\n"
            + "    " + otpCode + "\n\n"
            + "Enter this code on the verification page to activate your account.\n"
            + "This code expires in 15 minutes.\n\n"
            + "If you did not create a Doodle account, you can safely ignore this email.\n\n"
            + "— The Doodle Team\n\n"
            + "Do not reply to this email. This mailbox is not monitored.\n"
            + frontendUrl + "/verify-email";
    }

    private String buildPasswordResetBody(String fullName, String otpCode) {
        return "Hi " + fullName + ",\n\n"
            + "Your Doodle password reset code is:\n\n"
            + "    " + otpCode + "\n\n"
            + "Enter this code on the password reset page to continue.\n"
            + "This code expires in 15 minutes.\n\n"
            + "If you did not request a password reset, you can safely ignore this email.\n\n"
            + "— The Doodle Team\n\n"
            + "Do not reply to this email. This mailbox is not monitored.\n"
            + frontendUrl + "/forgot-password";
    }

    private String buildUsernameRecoveryBody(String fullName, List<String> usernames) {
        String usernameList = usernames.stream()
            .map(u -> "    @" + u)
            .reduce((a, b) -> a + "\n" + b)
            .orElse("    (none found)");

        String plural = usernames.size() == 1 ? "username" : "usernames";
        return "Hi " + fullName + ",\n\n"
            + "Here " + (usernames.size() == 1 ? "is" : "are") + " the " + plural
            + " registered to this email address:\n\n"
            + usernameList + "\n\n"
            + "You can sign in at: " + frontendUrl + "/login\n\n"
            + "If you did not request this, you can safely ignore this email.\n\n"
            + "— The Doodle Team\n\n"
            + "Do not reply to this email. This mailbox is not monitored.";
    }

    // ── HTTP transport ───────────────────────────────────────────────────────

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
                log.warn("Resend API returned status {} sending to domain={}: {}",
                    response.statusCode(), maskDomain(to), response.body());
                throw new IllegalStateException("Failed to deliver email via Resend API (status " + response.statusCode() + ")");
            }
        } catch (IOException | InterruptedException ex) {
            if (ex instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new IllegalStateException("Failed to call Resend API", ex);
        }
    }

    private String maskDomain(String email) {
        int at = email != null ? email.indexOf('@') : -1;
        return at >= 0 ? email.substring(at + 1) : "unknown";
    }
}
