package com.nearmefriends.api.auth;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * SMTP-backed email sender activated via AuthEmailConfiguration when Spring Mail is configured
 * (e.g., SPRING_MAIL_HOST, SPRING_MAIL_PORT, SPRING_MAIL_USERNAME, SPRING_MAIL_PASSWORD).
 */
public class SmtpAuthEmailSender implements AuthEmailSender {

    private final JavaMailSender mailSender;
    private final String fromAddress;
    private final String frontendUrl;

    public SmtpAuthEmailSender(
        JavaMailSender mailSender,
        String fromAddress,
        String frontendUrl
    ) {
        this.mailSender = mailSender;
        this.fromAddress = (fromAddress == null || fromAddress.isBlank())
            ? "noreply@nearmefriends.local"
            : fromAddress.trim();
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/$", "") : "http://localhost:3000";
    }

    @Override
    public boolean deliversExternalEmail() {
        return true;
    }

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String rawToken) {
        String encodedToken = URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(fromAddress);
        msg.setTo(recipientEmail);
        msg.setSubject("Verify your Near Me Friends account");
        msg.setText(
            "Hi " + fullName + ",\n\n"
                + "Your verification code is:\n" + rawToken + "\n\n"
                + "Verify your account at: " + frontendUrl + "/verify-email?token=" + encodedToken + "\n\n"
                + "This code expires in 24 hours."
        );
        mailSender.send(msg);
    }

    @Override
    public void sendPasswordResetEmail(String recipientEmail, String fullName, String rawToken) {
        String encodedToken = URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(fromAddress);
        msg.setTo(recipientEmail);
        msg.setSubject("Reset your Near Me Friends password");
        msg.setText(
            "Hi " + fullName + ",\n\n"
                + "Your password reset code is:\n" + rawToken + "\n\n"
                + "Reset your password at: " + frontendUrl + "/reset-password?token=" + encodedToken + "\n\n"
                + "If you didn't request this, you can ignore this email."
        );
        mailSender.send(msg);
    }
}
