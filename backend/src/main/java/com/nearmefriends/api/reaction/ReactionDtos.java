package com.nearmefriends.api.reaction;

import java.util.UUID;

public final class ReactionDtos {

    private ReactionDtos() {
    }

    public record ToggleReactionRequest(ReactionType reactionType) {
    }

    public record ReactionSummaryResponse(
        UUID postId,
        boolean likedByMe,
        ReactionType myReactionType,
        long likeCount
    ) {
    }

    public record PostReactionStats(
        long count,
        ReactionType viewerReaction
    ) {
    }
}
