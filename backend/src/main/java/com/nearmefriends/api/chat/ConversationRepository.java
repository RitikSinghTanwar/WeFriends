package com.nearmefriends.api.chat;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ConversationRepository extends JpaRepository<Conversation, UUID> {

    Optional<Conversation> findByDirectPairKey(String directPairKey);

    @Query("""
        SELECT c FROM Conversation c
        JOIN ConversationMember cm ON cm.id.conversationId = c.id
        WHERE cm.id.userId = :userId
        ORDER BY COALESCE(c.lastMessageAt, c.createdAt) DESC
        """)
    List<Conversation> findAllForUserOrderByActivityDesc(@Param("userId") UUID userId);
}
