package com.nearmefriends.api.post;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.comment.CommentService;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.feed.FeedService;
import com.nearmefriends.api.post.PostDtos.CreatePostRequest;
import com.nearmefriends.api.post.PostDtos.UpdatePostRequest;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.reaction.ReactionDtos.PostReactionStats;
import com.nearmefriends.api.reaction.ReactionService;
import com.nearmefriends.api.reaction.ReactionType;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class PostAndFeedServiceTest {

    @Mock
    private PostRepository postRepository;
    @Mock
    private PostMediaRepository postMediaRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private PrivacySettingsRepository privacyRepository;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private CommentService commentService;
    @Mock
    private ReactionService reactionService;

    private PostAccessService postAccessService;
    private PostService postService;
    private FeedService feedService;

    @BeforeEach
    void setUp() {
        postAccessService = new PostAccessService(
            postRepository,
            userRepository,
            privacyRepository,
            relationshipAccessLookup
        );
        postService = new PostService(
            postRepository,
            postMediaRepository,
            postAccessService,
            mediaStorageService,
            relationshipAccessLookup,
            userRepository,
            privacyRepository
        );
        feedService = new FeedService(
            postService,
            commentService,
            reactionService,
            userRepository,
            profileRepository,
            mediaStorageService,
            relationshipAccessLookup
        );
    }

    @Test
    void nonFriendsCannotReadFriendsOnlyPosts() {
        UUID authorId = UUID.randomUUID();
        UUID strangerId = UUID.randomUUID();
        UUID friendId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        Post friendsPost = post(postId, authorId, "Friends only update", PostVisibility.FRIENDS);
        when(postRepository.findById(postId)).thenReturn(Optional.of(friendsPost));
        when(userRepository.findById(authorId)).thenReturn(Optional.of(activeUser(authorId, "Aarav")));
        when(privacyRepository.findById(authorId)).thenReturn(Optional.empty());

        when(relationshipAccessLookup.isBlockedEitherWay(strangerId, authorId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(strangerId, authorId)).thenReturn(false);
        assertThrows(ForbiddenException.class, () -> postAccessService.loadReadablePost(strangerId, postId));

        when(relationshipAccessLookup.isBlockedEitherWay(friendId, authorId)).thenReturn(false);
        when(relationshipAccessLookup.areFriends(friendId, authorId)).thenReturn(true);
        assertEquals(postId, postAccessService.loadReadablePost(friendId, postId).getId());
    }

    @Test
    void blockedUsersCannotReadEvenPublicPosts() {
        UUID authorId = UUID.randomUUID();
        UUID blockedViewerId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        Post publicPost = post(postId, authorId, "Public update", PostVisibility.PUBLIC);
        when(postRepository.findById(postId)).thenReturn(Optional.of(publicPost));
        when(userRepository.findById(authorId)).thenReturn(Optional.of(activeUser(authorId, "Aarav")));
        when(relationshipAccessLookup.isBlockedEitherWay(blockedViewerId, authorId)).thenReturn(true);

        assertThrows(NotFoundException.class, () -> postAccessService.loadReadablePost(blockedViewerId, postId));
    }

    @Test
    void createPostValidatesContentAndMediaKeyOwnership() {
        UUID authorId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        when(userRepository.findById(authorId)).thenReturn(Optional.of(activeUser(authorId, "Aarav")));

        assertThrows(
            BadRequestException.class,
            () -> postService.createPost(authorId, new CreatePostRequest("   ", PostVisibility.FRIENDS, List.of()))
        );

        assertThrows(
            BadRequestException.class,
            () -> postService.createPost(
                authorId,
                new CreatePostRequest("Hi", PostVisibility.PUBLIC, List.of("post-" + otherUserId + "-123.png"))
            )
        );

        String validKey = "post-" + authorId + "-abc.png";
        when(postRepository.save(any())).thenAnswer(inv -> {
            Post p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        Post saved = postService.createPost(
            authorId,
            new CreatePostRequest("Hello Bengaluru!", PostVisibility.PUBLIC, List.of(validKey))
        );
        assertEquals("Hello Bengaluru!", saved.getContent());
        verify(postMediaRepository).saveAll(any());
    }

    @Test
    void onlyAuthorCanUpdateOrDeletePost() {
        UUID authorId = UUID.randomUUID();
        UUID otherId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        Post existing = post(postId, authorId, "Original", PostVisibility.FRIENDS);
        when(postRepository.findById(postId)).thenReturn(Optional.of(existing));

        assertThrows(
            ForbiddenException.class,
            () -> postService.updatePost(otherId, postId, new UpdatePostRequest("Hacked", PostVisibility.PUBLIC))
        );
        assertThrows(ForbiddenException.class, () -> postService.deletePost(otherId, postId));

        when(postMediaRepository.findByPostIdInOrderBySortOrderAsc(List.of(postId))).thenReturn(List.of());
        when(postRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        Post updated = postService.updatePost(authorId, postId, new UpdatePostRequest("Edited", PostVisibility.PUBLIC));
        assertEquals("Edited", updated.getContent());
        assertEquals(PostVisibility.PUBLIC, updated.getVisibility());

        postService.deletePost(authorId, postId);
        assertTrue(existing.isDeleted());
    }

    @Test
    void feedHydratesBatchWithoutNPlusOneAndFiltersBlockedAuthors() {
        UUID viewerId = UUID.randomUUID();
        UUID friendId = UUID.randomUUID();
        UUID blockedId = UUID.randomUUID();
        UUID p1Id = UUID.randomUUID();
        UUID p2Id = UUID.randomUUID();

        Post p1 = post(p1Id, friendId, "Coffee time", PostVisibility.FRIENDS);
        Post p2 = post(p2Id, blockedId, "Should be hidden", PostVisibility.PUBLIC);

        when(relationshipAccessLookup.listFriendIds(viewerId)).thenReturn(java.util.Set.of(friendId));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, friendId)).thenReturn(false);
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, blockedId)).thenReturn(true);
        when(postRepository.findVisibleFeedPosts(eq(viewerId), any(), eq(false), eq(PageRequest.of(0, 20))))
            .thenReturn(new PageImpl<>(List.of(p1, p2)));

        when(postMediaRepository.findByPostIdInOrderBySortOrderAsc(List.of(p1Id))).thenReturn(List.of());
        when(commentService.countActiveByPostIds(List.of(p1Id))).thenReturn(Map.of(p1Id, 3L));
        when(reactionService.summarizeByPostIds(viewerId, List.of(p1Id)))
            .thenReturn(Map.of(p1Id, new PostReactionStats(5L, ReactionType.LIKE)));
        when(userRepository.findAllById(List.of(friendId))).thenReturn(List.of(activeUser(friendId, "Diya")));

        UserProfile diyaProfile = new UserProfile();
        diyaProfile.setUserId(friendId);
        diyaProfile.setDisplayName("Diya K");
        diyaProfile.setCity("Bengaluru");
        when(profileRepository.findAllById(List.of(friendId))).thenReturn(List.of(diyaProfile));

        var feed = feedService.getFeed(viewerId, "ALL", 0, 20);
        assertEquals(1, feed.items().size());
        var item = feed.items().get(0);
        assertEquals("Diya K", item.author().displayName());
        assertEquals(5L, item.likeCount());
        assertEquals(3L, item.commentCount());
        assertTrue(item.likedByMe());
        assertFalse(item.isAuthor());
    }

    @Test
    void userPostsRespectFriendshipAndProfileVisibility() {
        UUID viewerId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(userRepository.findById(targetId)).thenReturn(Optional.of(activeUser(targetId, "Diya")));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, targetId)).thenReturn(false);

        PrivacySettings friendsOnlyProfile = new PrivacySettings();
        friendsOnlyProfile.setUserId(targetId);
        friendsOnlyProfile.setProfileVisibility(ProfileVisibility.FRIENDS_ONLY);
        when(privacyRepository.findById(targetId)).thenReturn(Optional.of(friendsOnlyProfile));
        when(relationshipAccessLookup.areFriends(viewerId, targetId)).thenReturn(false);

        assertThrows(ForbiddenException.class, () -> postService.findUserPosts(viewerId, targetId, 0, 20));
    }

    private static Post post(UUID id, UUID authorId, String content, PostVisibility visibility) {
        Post p = new Post();
        p.setId(id);
        p.setAuthorId(authorId);
        p.setContent(content);
        p.setVisibility(visibility);
        p.setCreatedAt(Instant.now());
        p.setUpdatedAt(Instant.now());
        return p;
    }

    private static User activeUser(UUID id, String fullName) {
        User u = new User();
        u.setId(id);
        u.setEmail(fullName.toLowerCase() + "@example.com");
        u.setFullName(fullName);
        u.setCity("Bengaluru");
        u.setPasswordHash("hashed");
        u.setDateOfBirth(LocalDate.now().minusYears(25));
        u.setStatus(UserStatus.ACTIVE);
        return u;
    }
}
