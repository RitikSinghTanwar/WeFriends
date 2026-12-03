package com.nearmefriends.api.comment;

import com.nearmefriends.api.comment.CommentDtos.CommentPageResponse;
import com.nearmefriends.api.comment.CommentDtos.CommentView;
import com.nearmefriends.api.comment.CommentDtos.CreateCommentRequest;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.PostCommentedEvent;
import com.nearmefriends.api.post.Post;
import com.nearmefriends.api.post.PostAccessService;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class CommentService {

    private static final int MAX_PAGE_SIZE = 50;

    private final CommentRepository commentRepository;
    private final PostAccessService postAccessService;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final MediaStorageService mediaStorageService;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final ApplicationEventPublisher eventPublisher;

    public CommentService(
        CommentRepository commentRepository,
        PostAccessService postAccessService,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup,
        ApplicationEventPublisher eventPublisher
    ) {
        this.commentRepository = commentRepository;
        this.postAccessService = postAccessService;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.mediaStorageService = mediaStorageService;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public CommentPageResponse listComments(UUID viewerId, UUID postId, int page, int size) {
        postAccessService.loadReadablePost(viewerId, postId);
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Page<Comment> result = commentRepository.findByPostIdAndDeletedFalseOrderByCreatedAtAsc(
            postId,
            PageRequest.of(clampedPage, clampedSize)
        );
        List<Comment> visibleComments = result.getContent().stream()
            .filter(c -> !relationshipAccessLookup.isBlockedEitherWay(viewerId, c.getAuthorId()))
            .toList();

        List<UUID> authorIds = visibleComments.stream().map(Comment::getAuthorId).distinct().toList();
        Map<UUID, User> users = authorIds.isEmpty()
            ? Map.of()
            : userRepository.findAllById(authorIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = authorIds.isEmpty()
            ? Map.of()
            : profileRepository.findAllById(authorIds).stream()
                .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));

        List<CommentView> items = visibleComments.stream()
            .filter(c -> {
                User author = users.get(c.getAuthorId());
                return author != null && author.getStatus() == UserStatus.ACTIVE;
            })
            .map(c -> toView(c, users.get(c.getAuthorId()), profiles.get(c.getAuthorId()), viewerId))
            .toList();

        return new CommentPageResponse(items, clampedPage, clampedSize, result.hasNext());
    }

    @Transactional
    public CommentView addComment(UUID actorId, UUID postId, CreateCommentRequest request) {
        Post post = postAccessService.loadReadablePost(actorId, postId);
        User actor = userRepository.findById(actorId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User account not found"));

        String trimmedBody = request.body() != null ? request.body().trim() : "";
        if (trimmedBody.isEmpty()) {
            throw new BadRequestException("Comment cannot be empty");
        }

        Comment comment = new Comment();
        comment.setPostId(postId);
        comment.setAuthorId(actorId);
        comment.setBody(trimmedBody);
        Comment saved = commentRepository.save(comment);

        if (!post.getAuthorId().equals(actorId)) {
            eventPublisher.publishEvent(new PostCommentedEvent(postId, post.getAuthorId(), actorId));
        }

        UserProfile profile = profileRepository.findById(actorId).orElse(null);
        return toView(saved, actor, profile, actorId);
    }

    @Transactional
    public void deleteComment(UUID actorId, UUID postId, UUID commentId) {
        Comment comment = commentRepository.findById(commentId)
            .filter(c -> !c.isDeleted() && c.getPostId().equals(postId))
            .orElseThrow(() -> new NotFoundException("Comment not found"));
        if (!comment.getAuthorId().equals(actorId)) {
            throw new ForbiddenException("Only the comment author can delete this comment");
        }
        comment.setDeleted(true);
        commentRepository.save(comment);
    }

    @Transactional(readOnly = true)
    public Map<UUID, Long> countActiveByPostIds(Collection<UUID> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, Long> counts = new HashMap<>();
        for (Object[] row : commentRepository.countActiveByPostIds(postIds)) {
            counts.put((UUID) row[0], ((Number) row[1]).longValue());
        }
        return counts;
    }

    private CommentView toView(Comment comment, User author, UserProfile profile, UUID viewerId) {
        String displayName = profile != null
            ? profile.getDisplayName()
            : (author != null ? author.getFullName() : "User");
        String avatarUrl = profile != null ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey()) : null;
        return new CommentView(
            comment.getId(),
            comment.getPostId(),
            comment.getAuthorId(),
            displayName,
            avatarUrl,
            comment.getBody(),
            comment.getAuthorId().equals(viewerId),
            comment.getCreatedAt()
        );
    }
}
