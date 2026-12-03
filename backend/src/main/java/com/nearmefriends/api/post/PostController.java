package com.nearmefriends.api.post;

import com.nearmefriends.api.feed.FeedService;
import com.nearmefriends.api.post.PostDtos.CreatePostRequest;
import com.nearmefriends.api.post.PostDtos.PostView;
import com.nearmefriends.api.post.PostDtos.UpdatePostRequest;
import com.nearmefriends.api.post.PostDtos.UploadedPostMediaResponse;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/posts")
public class PostController {

    private final PostService postService;
    private final FeedService feedService;

    public PostController(PostService postService, FeedService feedService) {
        this.postService = postService;
        this.feedService = feedService;
    }

    @PostMapping(value = "/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UploadedPostMediaResponse> uploadPostMedia(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam("file") MultipartFile file
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(postService.uploadPostMedia(principal.userId(), file));
    }

    @PostMapping
    public ResponseEntity<PostView> createPost(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreatePostRequest request
    ) {
        Post created = postService.createPost(principal.userId(), request);
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(feedService.hydrateSingle(principal.userId(), created));
    }

    @PutMapping("/{postId}")
    public PostView updatePost(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId,
        @Valid @RequestBody UpdatePostRequest request
    ) {
        Post updated = postService.updatePost(principal.userId(), postId, request);
        return feedService.hydrateSingle(principal.userId(), updated);
    }

    @DeleteMapping("/{postId}")
    public ResponseEntity<Void> deletePost(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId
    ) {
        postService.deletePost(principal.userId(), postId);
        return ResponseEntity.noContent().build();
    }
}
