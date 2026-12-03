package com.nearmefriends.api.comment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.comment.CommentDtos.CreateCommentRequest;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.SocialEvents.PostCommentedEvent;
import com.nearmefriends.api.common.SocialEvents.PostLikedEvent;
import com.nearmefriends.api.post.Post;
import com.nearmefriends.api.post.PostAccessService;
import com.nearmefriends.api.post.PostVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.reaction.PostReaction;
import com.nearmefriends.api.reaction.PostReactionRepository;
import com.nearmefriends.api.reaction.ReactionService;
import com.nearmefriends.api.reaction.ReactionType;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
class CommentAndReactionServiceTest {

    @Mock
    private CommentRepository commentRepository;
    @Mock
    private PostReactionRepository reactionRepository;
    @Mock
    private PostAccessService postAccessService;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private CommentService commentService;
    private ReactionService reactionService;

    @BeforeEach
    void setUp() {
        commentService = new CommentService(
            commentRepository,
            postAccessService,
            userRepository,
            profileRepository,
            mediaStorageService,
            relationshipAccessLookup,
            eventPublisher
        );
        reactionService = new ReactionService(
            reactionRepository,
            postAccessService,
            eventPublisher
        );
    }

    @Test
    void addCommentChecksPostAccessPublishesEventAndDeleteChecksOwnership() {
        UUID authorId = UUID.randomUUID();
        UUID friendId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();
        UUID commentId = UUID.randomUUID();

        Post post = new Post();
        post.setId(postId);
        post.setAuthorId(authorId);
        post.setVisibility(PostVisibility.FRIENDS);

        when(postAccessService.loadReadablePost(friendId, postId)).thenReturn(post);
        when(userRepository.findById(friendId)).thenReturn(Optional.of(activeUser(friendId, "Diya")));
        when(profileRepository.findById(friendId)).thenReturn(Optional.empty());
        when(commentRepository.save(any())).thenAnswer(inv -> {
            Comment c = inv.getArgument(0);
            c.setId(commentId);
            return c;
        });

        var view = commentService.addComment(friendId, postId, new CreateCommentRequest("  Nice shot!  "));
        assertEquals("Nice shot!", view.body());
        verify(eventPublisher).publishEvent(new PostCommentedEvent(postId, authorId, friendId));

        Comment savedComment = new Comment();
        savedComment.setId(commentId);
        savedComment.setPostId(postId);
        savedComment.setAuthorId(friendId);
        when(commentRepository.findById(commentId)).thenReturn(Optional.of(savedComment));

        assertThrows(ForbiddenException.class, () -> commentService.deleteComment(authorId, postId, commentId));
        commentService.deleteComment(friendId, postId, commentId);
        assertTrue(savedComment.isDeleted());
    }

    @Test
    void toggleReactionAddsUpdatesAndRemovesReaction() {
        UUID authorId = UUID.randomUUID();
        UUID friendId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        Post post = new Post();
        post.setId(postId);
        post.setAuthorId(authorId);

        when(postAccessService.loadReadablePost(friendId, postId)).thenReturn(post);
        when(reactionRepository.findByPostIdAndUserId(postId, friendId)).thenReturn(Optional.empty());
        when(reactionRepository.countByPostId(postId)).thenReturn(1L);

        var added = reactionService.toggleReaction(friendId, postId, ReactionType.LIKE);
        assertTrue(added.likedByMe());
        assertEquals(ReactionType.LIKE, added.myReactionType());
        assertEquals(1L, added.likeCount());
        verify(eventPublisher).publishEvent(new PostLikedEvent(postId, authorId, friendId));

        PostReaction existing = new PostReaction();
        existing.setPostId(postId);
        existing.setUserId(friendId);
        existing.setReactionType(ReactionType.LIKE);
        when(reactionRepository.findByPostIdAndUserId(postId, friendId)).thenReturn(Optional.of(existing));
        when(reactionRepository.countByPostId(postId)).thenReturn(0L);

        var removed = reactionService.toggleReaction(friendId, postId, ReactionType.LIKE);
        assertFalse(removed.likedByMe());
        assertNull(removed.myReactionType());
        verify(reactionRepository).delete(existing);
    }

    @Test
    void reactingToOwnPostDoesNotEmitNotificationEvent() {
        UUID authorId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        Post post = new Post();
        post.setId(postId);
        post.setAuthorId(authorId);
        when(postAccessService.loadReadablePost(authorId, postId)).thenReturn(post);
        when(reactionRepository.findByPostIdAndUserId(postId, authorId)).thenReturn(Optional.empty());
        when(reactionRepository.countByPostId(postId)).thenReturn(1L);

        reactionService.toggleReaction(authorId, postId, ReactionType.LOVE);
        verify(eventPublisher, never()).publishEvent(any());
    }

    private static User activeUser(UUID id, String fullName) {
        User u = new User();
        u.setId(id);
        u.setEmail(fullName.toLowerCase() + "@example.com");
        u.setFullName(fullName);
        u.setPasswordHash("hashed");
        u.setDateOfBirth(LocalDate.now().minusYears(24));
        u.setStatus(UserStatus.ACTIVE);
        return u;
    }
}
