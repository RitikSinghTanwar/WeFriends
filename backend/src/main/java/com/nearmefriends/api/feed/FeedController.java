package com.nearmefriends.api.feed;

import com.nearmefriends.api.post.PostDtos.FeedPageResponse;
import com.nearmefriends.api.post.PostDtos.PostView;
import com.nearmefriends.api.security.AuthenticatedUser;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1")
public class FeedController {

    private final FeedService feedService;

    public FeedController(FeedService feedService) {
        this.feedService = feedService;
    }

    @GetMapping("/posts")
    public FeedPageResponse getFeed(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(defaultValue = "ALL") String scope,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return feedService.getFeed(principal.userId(), scope, page, size);
    }

    @GetMapping("/posts/{postId}")
    public PostView getPost(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId
    ) {
        return feedService.getPost(principal.userId(), postId);
    }

    @GetMapping("/users/{userId}/posts")
    public FeedPageResponse getUserPosts(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID userId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return feedService.getUserPosts(principal.userId(), userId, page, size);
    }
}
