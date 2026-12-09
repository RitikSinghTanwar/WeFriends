package com.nearmefriends.api.chat;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatMessageReactionRepository extends JpaRepository<ChatMessageReaction, ChatMessageReactionId> {

    List<ChatMessageReaction> findByIdMessageIdIn(Collection<UUID> messageIds);

    List<ChatMessageReaction> findByIdMessageId(UUID messageId);
}
