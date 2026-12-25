package com.nearmefriends.api.profile;

import com.nearmefriends.api.common.SocialEvents.ProfileUpdatedEvent;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@Profile("!dev-no-db")
public class ProfileSyncEventListener {

    public record ProfileUpdateBroadcast(UUID userId, String kind, Instant timestamp) {
    }

    private final SimpMessagingTemplate messagingTemplate;

    public ProfileSyncEventListener(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onProfileUpdated(ProfileUpdatedEvent event) {
        if (event == null || event.userId() == null) {
            return;
        }
        messagingTemplate.convertAndSend(
            "/topic/profile-updates",
            new ProfileUpdateBroadcast(event.userId(), event.kind(), Instant.now())
        );
    }
}
