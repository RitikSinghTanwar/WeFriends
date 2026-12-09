package com.nearmefriends.api.story;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoryRepository extends JpaRepository<Story, UUID> {

    List<Story> findAllByExpiresAtAfterOrderByCreatedAtAsc(Instant now);

    List<Story> findAllByExpiresAtLessThanEqual(Instant now);

    long countByAuthorIdAndExpiresAtAfter(UUID authorId, Instant now);
}
