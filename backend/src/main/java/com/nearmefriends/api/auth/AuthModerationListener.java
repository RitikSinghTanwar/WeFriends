package com.nearmefriends.api.auth;

import com.nearmefriends.api.common.SocialEvents.UserStatusModeratedEvent;
import java.time.Instant;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("!dev-no-db")
public class AuthModerationListener {

    private final RefreshTokenRepository refreshTokenRepository;

    public AuthModerationListener(RefreshTokenRepository refreshTokenRepository) {
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @EventListener
    @Transactional
    public void onUserStatusModerated(UserStatusModeratedEvent event) {
        if ("SUSPENDED".equals(event.newStatus()) || "BANNED".equals(event.newStatus())) {
            refreshTokenRepository.revokeAllUserTokens(event.userId(), Instant.now());
        }
    }
}
