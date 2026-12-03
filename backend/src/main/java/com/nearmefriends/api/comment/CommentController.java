package com.nearmefriends.api.comment;

import com.nearmefriends.api.comment.CommentDtos.CommentPageResponse;
import com.nearmefriends.api.comment.CommentDtos.CommentView;
import com.nearmefriends.api.comment.CommentDtos.CreateCommentRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/posts/{postId}/comments")
public class CommentController {

    private final CommentService commentService;

    public CommentController(CommentService commentService) {
        this.commentService = commentService;
    }

    @GetMapping
    public CommentPageResponse listComments(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return commentService.listComments(principal.userId(), postId, page, size);
    }

    @PostMapping
    public ResponseEntity<CommentView> addComment(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId,
        @Valid @RequestBody CreateCommentRequest request
    ) {
        CommentView view = commentService.addComment(principal.userId(), postId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(view);
    }

    @DeleteMapping("/{commentId}")
    public ResponseEntity<Void> deleteComment(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId,
        @PathVariable UUID commentId
    ) {
        commentService.deleteComment(principal.userId(), postId, commentId);
        return ResponseEntity.noContent().build();
    }
}
