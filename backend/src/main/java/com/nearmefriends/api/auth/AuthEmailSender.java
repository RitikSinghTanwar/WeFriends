package com.nearmefriends.api.auth;

public interface AuthEmailSender {
    void sendVerificationEmail(String recipientEmail, String fullName, String rawToken);

    void sendPasswordResetEmail(String recipientEmail, String fullName, String rawToken);

    default boolean deliversExternalEmail() {
        return false;
    }
}

