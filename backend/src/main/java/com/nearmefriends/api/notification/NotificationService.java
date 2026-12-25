package com.nearmefriends.api.notification;

import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.TransactionAfterCommit;
import com.nearmefriends.api.notification.NotificationDtos.NotificationPageResponse;
import com.nearmefriends.api.notification.NotificationDtos.NotificationPreferencesDto;
import com.nearmefriends.api.notification.NotificationDtos.NotificationUnreadCountResponse;
import com.nearmefriends.api.notification.NotificationDtos.NotificationView;
import com.nearmefriends.api.notification.NotificationDtos.UpdateNotificationPreferencesRequest;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class NotificationService {

    private static final int MAX_PAGE_SIZE = 50;

    private final NotificationRepository notificationRepository;
    private final NotificationPreferenceRepository preferenceRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final MediaStorageService mediaStorageService;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final SimpMessagingTemplate messagingTemplate;

    public NotificationService(
        NotificationRepository notificationRepository,
        NotificationPreferenceRepository preferenceRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup,
        SimpMessagingTemplate messagingTemplate
    ) {
        this.notificationRepository = notificationRepository;
        this.preferenceRepository = preferenceRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.mediaStorageService = mediaStorageService;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public void createAndDeliver(
        UUID recipientId,
        UUID actorId,
        NotificationType type,
        String referenceType,
        UUID referenceId,
        String title,
        String body
    ) {
        if (recipientId == null || actorId == null || recipientId.equals(actorId)) {
            return;
        }
        User recipient = userRepository.findById(recipientId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElse(null);
        if (recipient == null) {
            return;
        }
        if (relationshipAccessLookup.isBlockedEitherWay(recipientId, actorId)) {
            return;
        }

        NotificationPreference prefs = preferenceRepository.findById(recipientId).orElse(null);
        if (!isEnabledForType(prefs, type)) {
            return;
        }

        Notification notification = new Notification();
        notification.setRecipientId(recipientId);
        notification.setActorId(actorId);
        notification.setType(type);
        notification.setReferenceType(referenceType);
        notification.setReferenceId(referenceId);
        notification.setTitle(title);
        notification.setBody(body);
        Notification saved = notificationRepository.save(notification);

        User actor = userRepository.findById(actorId).orElse(null);
        UserProfile actorProfile = profileRepository.findById(actorId).orElse(null);
        NotificationView view = toView(saved, actor, actorProfile);

        TransactionAfterCommit.run(() ->
            messagingTemplate.convertAndSendToUser(
                recipientId.toString(),
                "/queue/notifications",
                view
            )
        );
    }

    @Transactional(readOnly = true)
    public NotificationPageResponse listNotifications(UUID viewerId, int page, int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Page<Notification> result = notificationRepository.findByRecipientIdOrderByCreatedAtDesc(
            viewerId,
            PageRequest.of(clampedPage, clampedSize)
        );
        long unreadCount = notificationRepository.countByRecipientIdAndReadFalse(viewerId);

        List<UUID> actorIds = result.getContent().stream()
            .map(Notification::getActorId)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
        Map<UUID, User> actors = actorIds.isEmpty()
            ? Map.of()
            : userRepository.findAllById(actorIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = actorIds.isEmpty()
            ? Map.of()
            : profileRepository.findAllById(actorIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));

        List<NotificationView> items = result.getContent().stream()
            .map(n -> {
                UUID actorId = n.getActorId();
                return toView(
                    n,
                    actorId != null ? actors.get(actorId) : null,
                    actorId != null ? profiles.get(actorId) : null
                );
            })
            .toList();

        return new NotificationPageResponse(items, clampedPage, clampedSize, result.hasNext(), unreadCount);
    }

    @Transactional(readOnly = true)
    public NotificationUnreadCountResponse getUnreadCount(UUID viewerId) {
        return new NotificationUnreadCountResponse(notificationRepository.countByRecipientIdAndReadFalse(viewerId));
    }

    @Transactional
    public NotificationView markRead(UUID actorId, UUID notificationId) {
        Notification notification = notificationRepository.findById(notificationId)
            .orElseThrow(() -> new NotFoundException("Notification not found"));
        if (!notification.getRecipientId().equals(actorId)) {
            throw new ForbiddenException("Cannot modify another user's notification");
        }
        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(Instant.now());
            notification = notificationRepository.save(notification);
        }
        User actor = notification.getActorId() != null
            ? userRepository.findById(notification.getActorId()).orElse(null)
            : null;
        UserProfile profile = notification.getActorId() != null
            ? profileRepository.findById(notification.getActorId()).orElse(null)
            : null;
        return toView(notification, actor, profile);
    }

    @Transactional
    public void markAllRead(UUID actorId) {
        notificationRepository.markAllRead(actorId, Instant.now());
    }

    @Transactional(readOnly = true)
    public NotificationPreferencesDto getPreferences(UUID userId) {
        NotificationPreference prefs = preferenceRepository.findById(userId)
            .orElseGet(() -> defaultPreferences(userId));
        return NotificationPreferencesDto.from(prefs);
    }

    @Transactional
    public NotificationPreferencesDto updatePreferences(
        UUID userId,
        UpdateNotificationPreferencesRequest request
    ) {
        NotificationPreference prefs = preferenceRepository.findById(userId)
            .orElseGet(() -> defaultPreferences(userId));
        prefs.setFriendRequests(request.friendRequests());
        prefs.setMessages(request.messages());
        prefs.setPostActivity(request.postActivity());
        prefs.setPushEnabled(request.pushEnabled());
        return NotificationPreferencesDto.from(preferenceRepository.save(prefs));
    }

    private boolean isEnabledForType(NotificationPreference prefs, NotificationType type) {
        if (prefs == null) {
            return true;
        }
        return switch (type) {
            case FRIEND_REQUEST, FRIEND_ACCEPTED -> prefs.isFriendRequests();
            case DIRECT_MESSAGE -> prefs.isMessages();
            case POST_COMMENT, POST_LIKE, PROFILE_LIKE, AVATAR_MAKEOVER, MYSTERY_SKETCH_REVEAL -> prefs.isPostActivity();
        };
    }

    private NotificationPreference defaultPreferences(UUID userId) {
        NotificationPreference pref = new NotificationPreference();
        pref.setUserId(userId);
        return pref;
    }

    private NotificationView toView(Notification n, User actor, UserProfile profile) {
        String actorName = profile != null
            ? profile.getDisplayName()
            : (actor != null ? actor.getFullName() : "Someone");
        String actorAvatar = profile != null
            ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey())
            : null;
        return new NotificationView(
            n.getId(),
            n.getType(),
            n.getActorId(),
            actorName,
            actorAvatar,
            n.getReferenceType(),
            n.getReferenceId(),
            n.getTitle(),
            n.getBody(),
            n.isRead(),
            n.getReadAt(),
            n.getCreatedAt()
        );
    }
}
