package com.nearmefriends.api.chat;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConversationMemberRepository extends JpaRepository<ConversationMember, ConversationMemberId> {

    boolean existsByIdConversationIdAndIdUserId(UUID conversationId, UUID userId);

    List<ConversationMember> findByIdConversationId(UUID conversationId);

    List<ConversationMember> findByIdConversationIdIn(Collection<UUID> conversationIds);
}
