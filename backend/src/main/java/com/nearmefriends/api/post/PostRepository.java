package com.nearmefriends.api.post;

import java.util.Collection;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostRepository extends JpaRepository<Post, UUID> {

    @Query("""
        SELECT p FROM Post p
        JOIN User u ON u.id = p.authorId
        LEFT JOIN PrivacySettings ps ON ps.userId = p.authorId
        WHERE p.deleted = false
          AND u.status = com.nearmefriends.api.user.UserStatus.ACTIVE
          AND (
            p.authorId = :viewerId
            OR (
              (ps.profileVisibility IS NULL OR ps.profileVisibility <> com.nearmefriends.api.profile.ProfileVisibility.PRIVATE)
              AND (
                p.authorId IN :selfAndFriendIds
                OR (
                  :friendsOnlyScope = false
                  AND p.visibility = com.nearmefriends.api.post.PostVisibility.PUBLIC
                  AND (ps.profileVisibility IS NULL OR ps.profileVisibility <> com.nearmefriends.api.profile.ProfileVisibility.FRIENDS_ONLY)
                )
              )
            )
          )
        ORDER BY p.createdAt DESC
        """)
    Page<Post> findVisibleFeedPosts(
        @Param("viewerId") UUID viewerId,
        @Param("selfAndFriendIds") Collection<UUID> selfAndFriendIds,
        @Param("friendsOnlyScope") boolean friendsOnlyScope,
        Pageable pageable
    );

    Page<Post> findByAuthorIdAndDeletedFalseOrderByCreatedAtDesc(UUID authorId, Pageable pageable);

    Page<Post> findByAuthorIdAndVisibilityAndDeletedFalseOrderByCreatedAtDesc(
        UUID authorId,
        PostVisibility visibility,
        Pageable pageable
    );
}
