package com.nearmefriends.api.story;

import com.nearmefriends.api.common.ReactionUtils.ReactionBadge;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class StoryDtos {

    private StoryDtos() {
    }

    public record UploadedStoryMediaResponse(
        String objectKey,
        String mediaUrl
    ) {
    }

    public record CreateStoryRequest(
        @Size(max = 255, message = "Media key cannot exceed 255 characters")
        String mediaKey,

        @Size(max = 500, message = "Caption cannot exceed 500 characters")
        String caption,

        @Pattern(
            regexp = "^#[0-9a-fA-F]{6}$",
            message = "Background color must be a valid 6-digit hex color"
        )
        String backgroundColor
    ) {
    }

    public record StoryReactionRequest(
        @NotBlank(message = "Reaction emoji is required")
        @Size(max = 16, message = "Reaction emoji too long")
        String emoji
    ) {
    }

    public record StoryItemDto(
        UUID id,
        String mediaUrl,
        String caption,
        String backgroundColor,
        Instant createdAt,
        Instant expiresAt,
        boolean isOwner,
        List<ReactionBadge> reactions
    ) {
        public StoryItemDto(
            UUID id,
            String mediaUrl,
            String caption,
            String backgroundColor,
            Instant createdAt,
            Instant expiresAt,
            boolean isOwner
        ) {
            this(id, mediaUrl, caption, backgroundColor, createdAt, expiresAt, isOwner, List.of());
        }
    }

    public record StoryTrayDto(
        UUID userId,
        String displayName,
        String avatarUrl,
        String gender,
        boolean isMine,
        Instant latestCreatedAt,
        List<StoryItemDto> stories
    ) {
    }
}
