package com.nearmefriends.api.feed;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.comment.CommentController;
import com.nearmefriends.api.comment.CommentDtos.CommentPageResponse;
import com.nearmefriends.api.comment.CommentDtos.CommentView;
import com.nearmefriends.api.comment.CommentService;
import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.post.Post;
import com.nearmefriends.api.post.PostController;
import com.nearmefriends.api.post.PostDtos.FeedPageResponse;
import com.nearmefriends.api.post.PostDtos.PostAuthorSummary;
import com.nearmefriends.api.post.PostDtos.PostView;
import com.nearmefriends.api.post.PostDtos.UploadedPostMediaResponse;
import com.nearmefriends.api.post.PostService;
import com.nearmefriends.api.post.PostVisibility;
import com.nearmefriends.api.reaction.ReactionController;
import com.nearmefriends.api.reaction.ReactionDtos.ReactionSummaryResponse;
import com.nearmefriends.api.reaction.ReactionService;
import com.nearmefriends.api.reaction.ReactionType;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.JwtAuthenticationFilter;
import com.nearmefriends.api.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest({PostController.class, FeedController.class, CommentController.class, ReactionController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class SocialFeedControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private PostService postService;
    @MockitoBean
    private FeedService feedService;
    @MockitoBean
    private CommentService commentService;
    @MockitoBean
    private ReactionService reactionService;

    @Test
    void endpointsRequireAuthenticationAndCsrf() throws Exception {
        mockMvc.perform(get("/api/v1/posts"))
            .andExpect(status().isUnauthorized());

        String jwt = jwtService.generateAccessToken(UUID.randomUUID(), "aarav@example.com", List.of("ROLE_USER"));
        mockMvc.perform(
                post("/api/v1/posts")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"content\":\"Hi\",\"visibility\":\"FRIENDS\"}")
            )
            .andExpect(status().isForbidden());
    }

    @Test
    void socialFeedPostsCommentsAndReactionsWorkWhenAuthenticated() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();
        UUID commentId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        Post createdPost = new Post();
        createdPost.setId(postId);
        createdPost.setAuthorId(userId);
        createdPost.setContent("Hello Bengaluru");
        createdPost.setVisibility(PostVisibility.FRIENDS);

        PostView postView = new PostView(
            postId,
            new PostAuthorSummary(userId, "Aarav", null, null, "Indiranagar", "Bengaluru"),
            "Hello Bengaluru",
            PostVisibility.FRIENDS,
            List.of(),
            0,
            0,
            false,
            null,
            true,
            Instant.now(),
            Instant.now()
        );

        when(postService.uploadPostMedia(eq(userId), any()))
            .thenReturn(new UploadedPostMediaResponse("post-" + userId + "-1.png", "/api/v1/media/post-" + userId + "-1.png"));
        when(postService.createPost(eq(userId), any())).thenReturn(createdPost);
        when(postService.updatePost(eq(userId), eq(postId), any())).thenReturn(createdPost);
        when(feedService.hydrateSingle(userId, createdPost)).thenReturn(postView);
        when(feedService.getFeed(userId, "ALL", 0, 20)).thenReturn(new FeedPageResponse(List.of(postView), 0, 20, false));
        when(feedService.getUserPosts(userId, userId, 0, 20)).thenReturn(new FeedPageResponse(List.of(postView), 0, 20, false));
        when(feedService.getPost(userId, postId)).thenReturn(postView);

        CommentView commentView = new CommentView(
            commentId, postId, userId, "Aarav", null, "Nice!", true, Instant.now()
        );
        when(commentService.addComment(eq(userId), eq(postId), any())).thenReturn(commentView);
        when(commentService.listComments(userId, postId, 0, 20))
            .thenReturn(new CommentPageResponse(List.of(commentView), 0, 20, false));
        when(reactionService.toggleReaction(userId, postId, ReactionType.LIKE))
            .thenReturn(new ReactionSummaryResponse(postId, true, ReactionType.LIKE, 1));

        MockMultipartFile file = new MockMultipartFile("file", "pic.png", "image/png", new byte[]{1, 2, 3});
        mockMvc.perform(
                multipart("/api/v1/posts/media")
                    .file(file)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.mediaUrl").value("/api/v1/media/post-" + userId + "-1.png"));

        mockMvc.perform(
                post("/api/v1/posts")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"content\":\"Hello Bengaluru\",\"visibility\":\"FRIENDS\",\"mediaKeys\":[]}")
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").value(postId.toString()));

        mockMvc.perform(
                get("/api/v1/posts?scope=ALL")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].content").value("Hello Bengaluru"));

        mockMvc.perform(
                get("/api/v1/users/" + userId + "/posts")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].id").value(postId.toString()));

        mockMvc.perform(
                put("/api/v1/posts/" + postId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"content\":\"Hello Bengaluru\",\"visibility\":\"FRIENDS\"}")
            )
            .andExpect(status().isOk());

        mockMvc.perform(
                post("/api/v1/posts/" + postId + "/comments")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"body\":\"Nice!\"}")
            )
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.body").value("Nice!"));

        mockMvc.perform(
                get("/api/v1/posts/" + postId + "/comments")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].id").value(commentId.toString()));

        mockMvc.perform(
                post("/api/v1/posts/" + postId + "/reactions")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"reactionType\":\"LIKE\"}")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.likedByMe").value(true))
            .andExpect(jsonPath("$.likeCount").value(1));

        mockMvc.perform(
                delete("/api/v1/posts/" + postId + "/comments/" + commentId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(commentService).deleteComment(userId, postId, commentId);

        mockMvc.perform(
                delete("/api/v1/posts/" + postId)
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isNoContent());
        verify(postService).deletePost(userId, postId);
    }
}
