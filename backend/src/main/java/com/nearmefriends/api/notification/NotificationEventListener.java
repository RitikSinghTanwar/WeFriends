package com.nearmefriends.api.notification;

import com.nearmefriends.api.common.SocialEvents.DirectMessageSentEvent;
import com.nearmefriends.api.common.SocialEvents.FriendRequestAcceptedEvent;
import com.nearmefriends.api.common.SocialEvents.FriendRequestSentEvent;
import com.nearmefriends.api.common.SocialEvents.PostCommentedEvent;
import com.nearmefriends.api.common.SocialEvents.PostLikedEvent;
import com.nearmefriends.api.common.SocialEvents.ProfileLikedByUserEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@Profile("!dev-no-db")
public class NotificationEventListener {

    private final NotificationService notificationService;

    public NotificationEventListener(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @EventListener
    public void onFriendRequestSent(FriendRequestSentEvent event) {
        notificationService.createAndDeliver(
            event.receiverId(),
            event.senderId(),
            NotificationType.FRIEND_REQUEST,
            "FRIEND_REQUEST",
            event.requestId(),
            "New friend request",
            "Sent you a friend request."
        );
    }

    @EventListener
    public void onFriendRequestAccepted(FriendRequestAcceptedEvent event) {
        notificationService.createAndDeliver(
            event.requesterId(),
            event.accepterId(),
            NotificationType.FRIEND_ACCEPTED,
            "USER",
            event.accepterId(),
            "Friend request accepted",
            "Accepted your friend request."
        );
    }

    @EventListener
    public void onDirectMessageSent(DirectMessageSentEvent event) {
        notificationService.createAndDeliver(
            event.recipientId(),
            event.senderId(),
            NotificationType.DIRECT_MESSAGE,
            "CONVERSATION",
            event.conversationId(),
            "New message",
            "Sent you a new direct message."
        );
    }

    @EventListener
    public void onPostCommented(PostCommentedEvent event) {
        notificationService.createAndDeliver(
            event.postAuthorId(),
            event.commenterId(),
            NotificationType.POST_COMMENT,
            "POST",
            event.postId(),
            "New comment on your post",
            "Commented on your post."
        );
    }

    @EventListener
    public void onPostLiked(PostLikedEvent event) {
        notificationService.createAndDeliver(
            event.postAuthorId(),
            event.likerId(),
            NotificationType.POST_LIKE,
            "POST",
            event.postId(),
            "New reaction on your post",
            "Liked your post."
        );
    }

    @EventListener
    public void onProfileLiked(ProfileLikedByUserEvent event) {
        notificationService.createAndDeliver(
            event.targetUserId(),
            event.actorId(),
            NotificationType.PROFILE_LIKE,
            "USER",
            event.actorId(),
            "Liked your profile",
            "Liked your profile on Discover. Tap to view."
        );
    }
}
