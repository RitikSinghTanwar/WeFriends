package com.nearmefriends.api.auth;

import java.util.List;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * SMTP-backed email sender (Spring JavaMailSender).
 * All messages are sent from a do-not-reply address.
 */
public class SmtpAuthEmailSender implements AuthEmailSender {

    private final JavaMailSender mailSender;
    private final String fromAddress;
    private final String frontendUrl;

    public SmtpAuthEmailSender(JavaMailSender mailSender, String fromAddress, String frontendUrl) {
        this.mailSender = mailSender;
        this.fromAddress = (fromAddress == null || fromAddress.isBlank())
            ? "Doodle <no-reply@doodle.app>"
            : fromAddress.trim();
        this.frontendUrl = frontendUrl != null ? frontendUrl.replaceAll("/$", "") : "http://localhost:3000";
    }

    @Override
    public boolean deliversExternalEmail() {
        return true;
    }

    @Override
    public void sendVerificationEmail(String recipientEmail, String fullName, String otpCode) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(fromAddress);
        msg.setTo(recipientEmail);
        msg.setSubject("Your Doodle verification code");
        msg.setText(buildVerificationBody(fullName, otpCode));
        mailSender.send(msg);
    }

    @Override
    public void sendPasswordResetOtpEmail(String recipientEmail, String fullName, String otpCode) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(fromAddress);
        msg.setTo(recipientEmail);
        msg.setSubject("Your Doodle password reset code");
        msg.setText(buildPasswordResetBody(fullName, otpCode));
        mailSender.send(msg);
    }

    @Override
    public void sendUsernameRecoveryEmail(String recipientEmail, String fullName, List<String> usernames) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(fromAddress);
        msg.setTo(recipientEmail);
        msg.setSubject("Your Doodle username(s)");
        msg.setText(buildUsernameRecoveryBody(fullName, usernames));
        mailSender.send(msg);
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
}
