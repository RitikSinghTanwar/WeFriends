package com.nearmefriends.api.friendship;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface FriendshipRepository extends JpaRepository<Friendship, UUID> {

    Optional<Friendship> findByUserLowIdAndUserHighId(UUID userLowId, UUID userHighId);

    boolean existsByUserLowIdAndUserHighId(UUID userLowId, UUID userHighId);

    @Query("""
        SELECT f FROM Friendship f
        WHERE f.userLowId = :userId OR f.userHighId = :userId
        ORDER BY f.createdAt DESC
        """)
    List<Friendship> findAllForUser(UUID userId);
}

