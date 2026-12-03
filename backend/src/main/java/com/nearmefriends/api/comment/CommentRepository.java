package com.nearmefriends.api.comment;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CommentRepository extends JpaRepository<Comment, UUID> {

    Page<Comment> findByPostIdAndDeletedFalseOrderByCreatedAtAsc(UUID postId, Pageable pageable);

    @Query("""
        SELECT c.postId, COUNT(c)
        FROM Comment c
        WHERE c.postId IN :postIds AND c.deleted = false
        GROUP BY c.postId
        """)
    List<Object[]> countActiveByPostIds(@Param("postIds") Collection<UUID> postIds);
}
