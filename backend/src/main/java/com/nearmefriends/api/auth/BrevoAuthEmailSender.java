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
 * Brevo (formerly Sendinblue) transactional email sender using their HTTPS REST API (port 443).
 * Works on Render free tier — no outbound SMTP required.
 * Activated via AuthEmailConfiguration when BREVO_API_KEY is non-blank.
 */
public class BrevoAuthEmailSender implements AuthEmailSender {

    private static final Logger log = LoggerFactory.getLogger(BrevoAuthEmailSender.class);
    private static final URI BREVO_API_URI = URI.create("https://api.brevo.com/v3/smtp/email");

    private final String apiKey;
    private final String fromEmail;
    private final String fromName;
    private final String frontendUrl;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public BrevoAuthEmailSender(String apiKey, String fromAddress, String frontendUrl) {
        this.apiKey = apiKey.trim();
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/$", "") : "http://localhost:3000";
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
        this.objectMapper = new ObjectMapper();

        // Parse "Name <email>" format or plain email
        if (fromAddress != null && fromAddress.contains("<")) {
            int lt = fromAddress.indexOf('<');
            int gt = fromAddress.indexOf('>');
            this.fromName = fromAddress.substring(0, lt).trim();
            this.fromEmail = fromAddress.substring(lt + 1, gt).trim();
        } else {
            this.fromName = "Doodle";
            this.fromEmail = (fromAddress != null && !fromAddress.isBlank())
                ? fromAddress.trim()
                : "no-reply@doodle.app";
        }
    }

    @Override
    public boolean deliversExternalEmail() {
        return true;
    }

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String otpCode) {
        send(recipientEmail, fullName,
            "Your Doodle verification code",
            buildVerificationBody(fullName, otpCode));
    }

    @Override
    public void sendPasswordResetOtpEmail(String recipientEmail, String fullName, String otpCode) {
        send(recipientEmail, fullName,
            "Your Doodle password reset code",
            buildPasswordResetBody(fullName, otpCode));
    }

    @Override
    public void sendUsernameRecoveryEmail(String recipientEmail, String fullName, List<String> usernames) {
        send(recipientEmail, fullName,
            "Your Doodle username(s)",
            buildUsernameRecoveryBody(fullName, usernames));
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

    private void send(String toEmail, String toName, String subject, String textContent) {
        try {
            Map<String, Object> body = Map.of(
                "sender", Map.of("name", fromName, "email", fromEmail),
                "to", List.of(Map.of("email", toEmail, "name", toName != null ? toName : "")),
                "subject", subject,
                "textContent", textContent
            );

            String json = objectMapper.writeValueAsString(body);

            HttpRequest request = HttpRequest.newBuilder(BREVO_API_URI)
                .timeout(Duration.ofSeconds(15))
                .header("api-key", apiKey)
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() >= 400) {
                log.warn("Brevo API returned status {} sending to domain={}: {}",
                    response.statusCode(), maskDomain(toEmail), response.body());
                throw new IllegalStateException(
                    "Failed to deliver email via Brevo API (status " + response.statusCode() + ")");
            }

            log.debug("Brevo email sent to domain={}", maskDomain(toEmail));

        } catch (IOException | InterruptedException ex) {
            if (ex instanceof InterruptedException) {
                Thread.currentThread().interrupt();
            }
            throw new IllegalStateException("Failed to call Brevo API", ex);
        }
    }

    private String maskDomain(String email) {
        int at = email != null ? email.indexOf('@') : -1;
        return at >= 0 ? email.substring(at + 1) : "unknown";
    }
}
