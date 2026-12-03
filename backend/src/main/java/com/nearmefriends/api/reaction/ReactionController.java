package com.nearmefriends.api.reaction;

import com.nearmefriends.api.reaction.ReactionDtos.ReactionSummaryResponse;
import com.nearmefriends.api.reaction.ReactionDtos.ToggleReactionRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/posts/{postId}/reactions")
public class ReactionController {

    private final ReactionService reactionService;

    public ReactionController(ReactionService reactionService) {
        this.reactionService = reactionService;
    }

    @PostMapping
    public ReactionSummaryResponse toggleReaction(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId,
        @RequestBody(required = false) ToggleReactionRequest request
    ) {
        ReactionType type = request != null ? request.reactionType() : ReactionType.LIKE;
        return reactionService.toggleReaction(principal.userId(), postId, type);
    }

    @DeleteMapping
    public ResponseEntity<Void> removeReaction(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID postId
    ) {
        reactionService.removeReaction(principal.userId(), postId);
        return ResponseEntity.noContent().build();
    }
}
