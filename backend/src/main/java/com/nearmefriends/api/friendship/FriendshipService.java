package com.nearmefriends.api.friendship;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ConflictException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.FriendRequestAcceptedEvent;
import com.nearmefriends.api.common.SocialEvents.FriendRequestSentEvent;
import com.nearmefriends.api.common.TransactionAfterCommit;
import com.nearmefriends.api.friendship.FriendshipDtos.FriendRequestView;
import com.nearmefriends.api.friendship.FriendshipDtos.FriendSummary;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipEventType;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipState;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipStatusResponse;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipSyncEvent;
import com.nearmefriends.api.profile.FriendRequestPolicy;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class FriendshipService {

    private final FriendRequestRepository friendRequestRepository;
    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final MediaStorageService mediaStorageService;
    private final ApplicationEventPublisher eventPublisher;
    private final SimpMessagingTemplate messagingTemplate;

    public FriendshipService(
        FriendRequestRepository friendRequestRepository,
        FriendshipRepository friendshipRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        PrivacySettingsRepository privacyRepository,
        RelationshipAccessLookup relationshipAccessLookup,
        MediaStorageService mediaStorageService,
        ApplicationEventPublisher eventPublisher,
        SimpMessagingTemplate messagingTemplate
    ) {
        this.friendRequestRepository = friendRequestRepository;
        this.friendshipRepository = friendshipRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.privacyRepository = privacyRepository;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.mediaStorageService = mediaStorageService;
        this.eventPublisher = eventPublisher;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public FriendRequestView sendRequest(UUID senderId, UUID targetUserId) {
        if (senderId.equals(targetUserId)) {
            throw new BadRequestException("Cannot send a friend request to yourself");
        }
        User target = userRepository.findById(targetUserId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));

        if (relationshipAccessLookup.isBlockedEitherWay(senderId, targetUserId)) {
            throw new ForbiddenException("Cannot send a friend request to this user");
        }
        if (relationshipAccessLookup.areFriends(senderId, targetUserId)) {
            throw new ConflictException("You are already friends");
        }
        if (friendRequestRepository.findPendingBetween(senderId, targetUserId).isPresent()) {
            throw new ConflictException("A pending friend request already exists");
        }

        PrivacySettings privacy = privacyRepository.findById(targetUserId).orElse(null);
        if (privacy != null) {
            if (privacy.getFriendRequestPolicy() == FriendRequestPolicy.NOBODY) {
                throw new ForbiddenException("This user is not accepting friend requests");
            }
            if (privacy.getFriendRequestPolicy() == FriendRequestPolicy.FRIENDS_OF_FRIENDS
                && relationshipAccessLookup.countMutualFriends(senderId, targetUserId) == 0) {
                throw new ForbiddenException("This user only accepts requests from friends of friends");
            }
        }

        FriendRequest request = new FriendRequest();
        request.setSenderId(senderId);
        request.setReceiverId(targetUserId);
        request.setStatus(FriendRequestStatus.PENDING);
        FriendRequest saved;
        try {
            saved = friendRequestRepository.save(request);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("A pending friend request already exists");
        }

        eventPublisher.publishEvent(new FriendRequestSentEvent(saved.getId(), senderId, targetUserId));
        publishRelationshipSync(RelationshipEventType.REQUEST_SENT, saved.getId(), senderId, targetUserId);
        return toRequestView(saved, targetUserId, target, profileRepository.findById(targetUserId).orElse(null));
    }

    @Transactional
    public FriendRequestView acceptRequest(UUID actorId, UUID requestId) {
        FriendRequest request = friendRequestRepository.findById(requestId)
            .orElseThrow(() -> new NotFoundException("Friend request not found"));
        if (!request.getReceiverId().equals(actorId)) {
            throw new ForbiddenException("Only the recipient can accept this friend request");
        }
        if (request.getStatus() != FriendRequestStatus.PENDING) {
            throw new ConflictException("Friend request is no longer pending");
        }
        if (relationshipAccessLookup.isBlockedEitherWay(actorId, request.getSenderId())) {
            throw new ForbiddenException("Cannot accept request from blocked user");
        }
        User sender = userRepository.findById(request.getSenderId())
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("Sender account is no longer active"));

        request.setStatus(FriendRequestStatus.ACCEPTED);
        FriendRequest saved = friendRequestRepository.save(request);

        UUID low = Friendship.low(actorId, request.getSenderId());
        UUID high = Friendship.high(actorId, request.getSenderId());
        if (!friendshipRepository.existsByUserLowIdAndUserHighId(low, high)) {
            Friendship friendship = new Friendship();
            friendship.setUserLowId(low);
            friendship.setUserHighId(high);
            friendshipRepository.save(friendship);
        }

        eventPublisher.publishEvent(new FriendRequestAcceptedEvent(saved.getId(), actorId, request.getSenderId()));
        publishRelationshipSync(RelationshipEventType.REQUEST_ACCEPTED, saved.getId(), actorId, request.getSenderId());
        UserProfile senderProfile = profileRepository.findById(request.getSenderId()).orElse(null);
        return toRequestView(saved, request.getSenderId(), sender, senderProfile);
    }

    @Transactional
    public FriendRequestView rejectRequest(UUID actorId, UUID requestId) {
        FriendRequest request = friendRequestRepository.findById(requestId)
            .orElseThrow(() -> new NotFoundException("Friend request not found"));
        if (!request.getReceiverId().equals(actorId)) {
            throw new ForbiddenException("Only the recipient can reject this friend request");
        }
        if (request.getStatus() != FriendRequestStatus.PENDING) {
            throw new ConflictException("Friend request is no longer pending");
        }
        request.setStatus(FriendRequestStatus.REJECTED);
        FriendRequest saved = friendRequestRepository.save(request);
        publishRelationshipSync(RelationshipEventType.REQUEST_REJECTED, saved.getId(), actorId, request.getSenderId());
        User sender = userRepository.findById(request.getSenderId()).orElse(null);
        return toRequestView(saved, request.getSenderId(), sender, profileRepository.findById(request.getSenderId()).orElse(null));
    }

    @Transactional
    public void cancelRequest(UUID actorId, UUID requestId) {
        FriendRequest request = friendRequestRepository.findById(requestId)
            .orElseThrow(() -> new NotFoundException("Friend request not found"));
        if (!request.getSenderId().equals(actorId)) {
            throw new ForbiddenException("Only the sender can cancel this friend request");
        }
        if (request.getStatus() != FriendRequestStatus.PENDING) {
            throw new ConflictException("Friend request is no longer pending");
        }
        request.setStatus(FriendRequestStatus.CANCELLED);
        friendRequestRepository.save(request);
        publishRelationshipSync(RelationshipEventType.REQUEST_CANCELLED, request.getId(), actorId, request.getReceiverId());
    }

    @Transactional
    public void removeFriend(UUID actorId, UUID friendUserId) {
        Friendship friendship = friendshipRepository.findByUserLowIdAndUserHighId(
            Friendship.low(actorId, friendUserId),
            Friendship.high(actorId, friendUserId)
        ).orElseThrow(() -> new NotFoundException("Friendship not found"));
        friendshipRepository.delete(friendship);
        publishRelationshipSync(RelationshipEventType.FRIEND_REMOVED, null, actorId, friendUserId);
    }

    @Transactional(readOnly = true)
    public List<FriendRequestView> listReceivedRequests(UUID userId) {
        List<FriendRequest> requests = friendRequestRepository
            .findByReceiverIdAndStatusOrderByCreatedAtDesc(userId, FriendRequestStatus.PENDING);
        return hydrateRequestViews(requests, true);
    }

    @Transactional(readOnly = true)
    public List<FriendRequestView> listSentRequests(UUID userId) {
        List<FriendRequest> requests = friendRequestRepository
            .findBySenderIdAndStatusOrderByCreatedAtDesc(userId, FriendRequestStatus.PENDING);
        return hydrateRequestViews(requests, false);
    }

    @Transactional(readOnly = true)
    public List<FriendSummary> listFriends(UUID userId) {
        List<Friendship> rows = friendshipRepository.findAllForUser(userId);
        List<UUID> friendIds = rows.stream()
            .map(f -> f.getUserLowId().equals(userId) ? f.getUserHighId() : f.getUserLowId())
            .toList();
        return hydrateFriendSummaries(friendIds, rows, userId);
    }

    @Transactional(readOnly = true)
    public List<FriendSummary> listMutualFriends(UUID viewerId, UUID targetUserId) {
        if (viewerId.equals(targetUserId)) {
            return List.of();
        }
        userRepository.findById(targetUserId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));
        if (relationshipAccessLookup.isBlockedEitherWay(viewerId, targetUserId)) {
            throw new NotFoundException("User not found");
        }
        PrivacySettings privacy = privacyRepository.findById(targetUserId).orElse(null);
        if (privacy != null) {
            boolean areFriends = relationshipAccessLookup.areFriends(viewerId, targetUserId);
            if (privacy.getProfileVisibility() == ProfileVisibility.PRIVATE
                || (privacy.getProfileVisibility() == ProfileVisibility.FRIENDS_ONLY && !areFriends)) {
                throw new ForbiddenException("Mutual friends are restricted by this user's privacy settings");
            }
        }

        Set<UUID> viewerFriendIds = friendshipRepository.findAllForUser(viewerId).stream()
            .map(f -> f.getUserLowId().equals(viewerId) ? f.getUserHighId() : f.getUserLowId())
            .collect(Collectors.toSet());
        List<Friendship> targetRows = friendshipRepository.findAllForUser(targetUserId);
        List<UUID> mutualIds = targetRows.stream()
            .map(f -> f.getUserLowId().equals(targetUserId) ? f.getUserHighId() : f.getUserLowId())
            .filter(viewerFriendIds::contains)
            .toList();
        return hydrateFriendSummaries(mutualIds, targetRows, targetUserId);
    }

    @Transactional(readOnly = true)
    public RelationshipStatusResponse getRelationshipStatus(UUID viewerId, UUID targetUserId) {
        if (viewerId.equals(targetUserId)) {
            return new RelationshipStatusResponse(targetUserId, RelationshipState.SELF, null);
        }
        userRepository.findById(targetUserId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));
        if (relationshipAccessLookup.isBlockedEitherWay(viewerId, targetUserId)) {
            throw new NotFoundException("User not found");
        }
        if (relationshipAccessLookup.areFriends(viewerId, targetUserId)) {
            return new RelationshipStatusResponse(targetUserId, RelationshipState.FRIENDS, null);
        }
        Optional<FriendRequest> pending = friendRequestRepository.findPendingBetween(viewerId, targetUserId);
        if (pending.isPresent()) {
            FriendRequest req = pending.get();
            RelationshipState state = req.getSenderId().equals(viewerId)
                ? RelationshipState.REQUEST_SENT
                : RelationshipState.REQUEST_RECEIVED;
            return new RelationshipStatusResponse(targetUserId, state, req.getId());
        }
        return new RelationshipStatusResponse(targetUserId, RelationshipState.NONE, null);
    }

    private List<FriendRequestView> hydrateRequestViews(List<FriendRequest> requests, boolean received) {
        if (requests.isEmpty()) return List.of();
        List<UUID> otherIds = requests.stream()
            .map(r -> received ? r.getSenderId() : r.getReceiverId())
            .distinct()
            .toList();
        Map<UUID, User> users = userRepository.findAllById(otherIds).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(otherIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));

        return requests.stream().map(req -> {
            UUID otherId = received ? req.getSenderId() : req.getReceiverId();
            return toRequestView(req, otherId, users.get(otherId), profiles.get(otherId));
        }).toList();
    }

    private List<FriendSummary> hydrateFriendSummaries(
        List<UUID> friendIds,
        List<Friendship> rows,
        UUID ownerId
    ) {
        if (friendIds.isEmpty()) return List.of();
        Map<UUID, User> users = userRepository.findAllById(friendIds).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(friendIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));
        Map<UUID, Friendship> byFriend = rows.stream().collect(Collectors.toMap(
            f -> f.getUserLowId().equals(ownerId) ? f.getUserHighId() : f.getUserLowId(),
            Function.identity(),
            (a, b) -> a
        ));

        return friendIds.stream()
            .filter(id -> users.containsKey(id) && users.get(id).getStatus() == UserStatus.ACTIVE)
            .filter(id -> !relationshipAccessLookup.isBlockedEitherWay(ownerId, id))
            .map(id -> {
                User u = users.get(id);
                UserProfile p = profiles.get(id);
                return new FriendSummary(
                    id,
                    p != null ? p.getDisplayName() : u.getFullName(),
                    p != null ? mediaStorageService.resolveMediaUrl(p.getAvatarKey()) : null,
                    p != null ? p.getGender() : null,
                    p != null ? p.getCity() : u.getCity(),
                    p != null ? p.getAreaLabel() : null,
                    byFriend.get(id).getCreatedAt()
                );
            })
            .toList();
    }

    private void publishRelationshipSync(
        RelationshipEventType eventType,
        UUID requestId,
        UUID actorId,
        UUID peerId
    ) {
        RelationshipSyncEvent event = new RelationshipSyncEvent(
            eventType,
            requestId,
            actorId,
            peerId,
            Instant.now()
        );
        TransactionAfterCommit.run(() -> {
            messagingTemplate.convertAndSendToUser(peerId.toString(), "/queue/relationships", event);
            messagingTemplate.convertAndSendToUser(actorId.toString(), "/queue/relationships", event);
        });
    }

    private FriendRequestView toRequestView(
        FriendRequest req,
        UUID otherUserId,
        User otherUser,
        UserProfile otherProfile
    ) {
        UUID otherId = otherUser != null ? otherUser.getId() : otherUserId;
        String name = otherProfile != null
            ? otherProfile.getDisplayName()
            : (otherUser != null ? otherUser.getFullName() : "User");
        String avatar = otherProfile != null ? mediaStorageService.resolveMediaUrl(otherProfile.getAvatarKey()) : null;
        String gender = otherProfile != null ? otherProfile.getGender() : null;
        String city = otherProfile != null ? otherProfile.getCity() : (otherUser != null ? otherUser.getCity() : null);
        return new FriendRequestView(req.getId(), otherId, name, avatar, gender, city, req.getStatus(), req.getCreatedAt());
    }
}

