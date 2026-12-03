package com.nearmefriends.api.reaction;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostReactionRepository extends JpaRepository<PostReaction, UUID> {

    Optional<PostReaction> findByPostIdAndUserId(UUID postId, UUID userId);

    long countByPostId(UUID postId);

    @Query("""
        SELECT r.postId, COUNT(r)
        FROM PostReaction r
        WHERE r.postId IN :postIds
        GROUP BY r.postId
        """)
    List<Object[]> countByPostIds(@Param("postIds") Collection<UUID> postIds);

    List<PostReaction> findByUserIdAndPostIdIn(UUID userId, Collection<UUID> postIds);
}
