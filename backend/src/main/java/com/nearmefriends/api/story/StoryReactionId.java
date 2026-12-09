package com.nearmefriends.api.story;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.UUID;

@Embeddable
public record StoryReactionId(
    @Column(name = "story_id", nullable = false) UUID storyId,
    @Column(name = "user_id", nullable = false) UUID userId
) implements Serializable {
}
