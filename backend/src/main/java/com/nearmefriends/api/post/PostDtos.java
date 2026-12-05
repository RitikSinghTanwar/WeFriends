package com.nearmefriends.api.post;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PostDtos {

    private PostDtos() {
    }

    public record CreatePostRequest(
        @Size(max = 2000, message = "Post content cannot exceed 2000 characters")
        String content,

        @NotNull(message = "Post visibility is required")
        PostVisibility visibility,

        @Size(max = 4, message = "Maximum 4 images per post")
        List<@Size(max = 255) String> mediaKeys
    ) {
    }

    public record UpdatePostRequest(
        @Size(max = 2000, message = "Post content cannot exceed 2000 characters")
        String content,

        @NotNull(message = "Post visibility is required")
        PostVisibility visibility
    ) {
    }

    public record UploadedPostMediaResponse(
        String objectKey,
        String mediaUrl
    ) {
    }

    public record PostMediaItem(
        UUID id,
        String objectKey,
        String mediaUrl,
        String mediaType,
        int sortOrder
    ) {
    }

    public record PostAuthorSummary(
        UUID userId,
        String displayName,
        String avatarUrl,
        String gender,
        String areaLabel,
        String city
    ) {
    }

    public record PostView(
        UUID id,
        PostAuthorSummary author,
        String content,
        PostVisibility visibility,
        List<PostMediaItem> media,
        long likeCount,
        long commentCount,
        boolean likedByMe,
        String myReactionType,
        boolean isAuthor,
        Instant createdAt,
        Instant updatedAt
    ) {
    }

    public record FeedPageResponse(
        List<PostView> items,
        int page,
        int size,
        boolean hasNext
    ) {
    }
}
