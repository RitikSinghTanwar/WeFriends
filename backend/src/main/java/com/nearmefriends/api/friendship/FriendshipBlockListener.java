package com.nearmefriends.api.friendship;

import com.nearmefriends.api.common.SocialEvents.UserBlockedEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("!dev-no-db")
public class FriendshipBlockListener {

    private final FriendshipRepository friendshipRepository;
    private final FriendRequestRepository friendRequestRepository;

    public FriendshipBlockListener(
        FriendshipRepository friendshipRepository,
        FriendRequestRepository friendRequestRepository
    ) {
        this.friendshipRepository = friendshipRepository;
        this.friendRequestRepository = friendRequestRepository;
    }

    @EventListener
    @Transactional
    public void onUserBlocked(UserBlockedEvent event) {
        friendshipRepository.findByUserLowIdAndUserHighId(
            Friendship.low(event.blockerId(), event.blockedId()),
            Friendship.high(event.blockerId(), event.blockedId())
        ).ifPresent(friendshipRepository::delete);

        friendRequestRepository.findPendingBetween(event.blockerId(), event.blockedId())
            .ifPresent(req -> {
                req.setStatus(FriendRequestStatus.CANCELLED);
                friendRequestRepository.save(req);
            });
    }
}
