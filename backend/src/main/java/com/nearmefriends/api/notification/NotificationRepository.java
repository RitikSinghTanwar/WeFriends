package com.nearmefriends.api.notification;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    Page<Notification> findByRecipientIdOrderByCreatedAtDesc(UUID recipientId, Pageable pageable);

    long countByRecipientIdAndReadFalse(UUID recipientId);

    @Modifying
    @Query("""
        UPDATE Notification n
        SET n.read = true, n.readAt = :now
        WHERE n.recipientId = :recipientId AND n.read = false
        """)
    int markAllRead(@Param("recipientId") UUID recipientId, @Param("now") Instant now);
}
