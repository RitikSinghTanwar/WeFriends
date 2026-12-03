package com.nearmefriends.api.comment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class CommentDtos {

    private CommentDtos() {
    }

    public record CreateCommentRequest(
        @NotBlank(message = "Comment cannot be empty")
        @Size(max = 1000, message = "Comment cannot exceed 1000 characters")
        String body
    ) {
    }

    public record CommentView(
        UUID id,
        UUID postId,
        UUID authorId,
        String authorDisplayName,
        String authorAvatarUrl,
        String body,
        boolean isAuthor,
        Instant createdAt
    ) {
    }

    public record CommentPageResponse(
        List<CommentView> items,
        int page,
        int size,
        boolean hasNext
    ) {
    }
}
