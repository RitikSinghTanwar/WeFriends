package com.nearmefriends.api.chat;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, UUID> {

    Page<ChatMessage> findByConversationIdOrderByCreatedAtDesc(UUID conversationId, Pageable pageable);

    long countByConversationIdAndSenderId(UUID conversationId, UUID senderId);

    @Modifying
    @Query("""
        UPDATE ChatMessage m
        SET m.status = com.nearmefriends.api.chat.MessageStatus.DELIVERED,
            m.deliveredAt = :now
        WHERE m.conversationId = :conversationId
          AND m.senderId <> :actorId
          AND m.status = com.nearmefriends.api.chat.MessageStatus.SENT
        """)
    int markDeliveredForRecipient(
        @Param("conversationId") UUID conversationId,
        @Param("actorId") UUID actorId,
        @Param("now") Instant now
    );

    @Modifying
    @Query("""
        UPDATE ChatMessage m
        SET m.status = com.nearmefriends.api.chat.MessageStatus.READ,
            m.readAt = :now,
            m.deliveredAt = COALESCE(m.deliveredAt, :now)
        WHERE m.conversationId = :conversationId
          AND m.senderId <> :actorId
          AND m.status <> com.nearmefriends.api.chat.MessageStatus.READ
        """)
    int markReadForRecipient(
        @Param("conversationId") UUID conversationId,
        @Param("actorId") UUID actorId,
        @Param("now") Instant now
    );

    @Query("""
        SELECT m.conversationId, COUNT(m)
        FROM ChatMessage m
        WHERE m.conversationId IN :conversationIds
          AND m.senderId <> :viewerId
          AND m.status <> com.nearmefriends.api.chat.MessageStatus.READ
        GROUP BY m.conversationId
        """)
    List<Object[]> countUnreadByConversationIds(
        @Param("conversationIds") Collection<UUID> conversationIds,
        @Param("viewerId") UUID viewerId
    );

    @Query("""
        SELECT m FROM ChatMessage m
        WHERE m.conversationId IN :conversationIds
          AND m.createdAt = (
              SELECT MAX(m2.createdAt)
              FROM ChatMessage m2
              WHERE m2.conversationId = m.conversationId
          )
        """)
    List<ChatMessage> findLatestByConversationIds(@Param("conversationIds") Collection<UUID> conversationIds);
}
