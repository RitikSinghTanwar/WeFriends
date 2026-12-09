package com.nearmefriends.api.story;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoryReactionRepository extends JpaRepository<StoryReaction, StoryReactionId> {

    List<StoryReaction> findByIdStoryIdIn(Collection<UUID> storyIds);

    List<StoryReaction> findByIdStoryId(UUID storyId);
}
