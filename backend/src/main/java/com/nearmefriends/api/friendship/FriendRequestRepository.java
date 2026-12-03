package com.nearmefriends.api.friendship;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface FriendRequestRepository extends JpaRepository<FriendRequest, UUID> {

    @Query("""
        SELECT fr FROM FriendRequest fr
        WHERE fr.status = 'PENDING'
          AND ((fr.senderId = :a AND fr.receiverId = :b) OR (fr.senderId = :b AND fr.receiverId = :a))
        """)
    Optional<FriendRequest> findPendingBetween(UUID a, UUID b);

    List<FriendRequest> findByReceiverIdAndStatusOrderByCreatedAtDesc(UUID receiverId, FriendRequestStatus status);

    List<FriendRequest> findBySenderIdAndStatusOrderByCreatedAtDesc(UUID senderId, FriendRequestStatus status);
}

