package com.nearmefriends.api.feed;

import com.nearmefriends.api.comment.CommentService;
import com.nearmefriends.api.post.Post;
import com.nearmefriends.api.post.PostDtos.FeedPageResponse;
import com.nearmefriends.api.post.PostDtos.PostAuthorSummary;
import com.nearmefriends.api.post.PostDtos.PostMediaItem;
import com.nearmefriends.api.post.PostDtos.PostView;
import com.nearmefriends.api.post.PostService;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.reaction.ReactionDtos.PostReactionStats;
import com.nearmefriends.api.reaction.ReactionService;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class FeedService {

    private final PostService postService;
    private final CommentService commentService;
    private final ReactionService reactionService;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final MediaStorageService mediaStorageService;
    private final RelationshipAccessLookup relationshipAccessLookup;

    public FeedService(
        PostService postService,
        CommentService commentService,
        ReactionService reactionService,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup
    ) {
        this.postService = postService;
        this.commentService = commentService;
        this.reactionService = reactionService;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.mediaStorageService = mediaStorageService;
        this.relationshipAccessLookup = relationshipAccessLookup;
    }

    @Transactional(readOnly = true)
    public FeedPageResponse getFeed(UUID viewerId, String scope, int page, int size) {
        boolean friendsOnlyScope = "FRIENDS".equalsIgnoreCase(scope);
        Page<Post> result = postService.findFeedPosts(viewerId, friendsOnlyScope, page, size);
        List<Post> nonBlocked = result.getContent().stream()
            .filter(p -> p.getAuthorId().equals(viewerId)
                || !relationshipAccessLookup.isBlockedEitherWay(viewerId, p.getAuthorId()))
            .toList();
        return new FeedPageResponse(
            hydratePosts(viewerId, nonBlocked),
            result.getNumber(),
            result.getSize(),
            result.hasNext()
        );
    }

    @Transactional(readOnly = true)
    public FeedPageResponse getUserPosts(UUID viewerId, UUID targetUserId, int page, int size) {
        Page<Post> result = postService.findUserPosts(viewerId, targetUserId, page, size);
        return new FeedPageResponse(
            hydratePosts(viewerId, result.getContent()),
            result.getNumber(),
            result.getSize(),
            result.hasNext()
        );
    }

    @Transactional(readOnly = true)
    public PostView getPost(UUID viewerId, UUID postId) {
        Post post = postService.getReadablePost(viewerId, postId);
        return hydratePosts(viewerId, List.of(post)).get(0);
    }

    public PostView hydrateSingle(UUID viewerId, Post post) {
        return hydratePosts(viewerId, List.of(post)).get(0);
    }

    private List<PostView> hydratePosts(UUID viewerId, List<Post> posts) {
        if (posts.isEmpty()) {
            return List.of();
        }
        List<UUID> postIds = posts.stream().map(Post::getId).toList();
        List<UUID> authorIds = posts.stream().map(Post::getAuthorId).distinct().toList();

        Map<UUID, List<PostMediaItem>> mediaByPost = postService.findMediaByPostIds(postIds);
        Map<UUID, Long> commentCounts = commentService.countActiveByPostIds(postIds);
        Map<UUID, PostReactionStats> reactionStats = reactionService.summarizeByPostIds(viewerId, postIds);
        Map<UUID, User> users = userRepository.findAllById(authorIds).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(authorIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));

        return posts.stream().map(post -> {
            User author = users.get(post.getAuthorId());
            UserProfile profile = profiles.get(post.getAuthorId());
            PostAuthorSummary authorSummary = new PostAuthorSummary(
                post.getAuthorId(),
                profile != null ? profile.getDisplayName() : (author != null ? author.getFullName() : "User"),
                profile != null ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey()) : null,
                profile != null ? profile.getGender() : null,
                profile != null ? profile.getAreaLabel() : null,
                profile != null ? profile.getCity() : (author != null ? author.getCity() : null)
            );
            PostReactionStats stats = reactionStats.getOrDefault(post.getId(), new PostReactionStats(0L, null));
            return new PostView(
                post.getId(),
                authorSummary,
                post.getContent(),
                post.getVisibility(),
                mediaByPost.getOrDefault(post.getId(), List.of()),
                stats.count(),
                commentCounts.getOrDefault(post.getId(), 0L),
                stats.viewerReaction() != null,
                stats.viewerReaction() != null ? stats.viewerReaction().name() : null,
                post.getAuthorId().equals(viewerId),
                post.getCreatedAt(),
                post.getUpdatedAt()
            );
        }).toList();
    }
}
