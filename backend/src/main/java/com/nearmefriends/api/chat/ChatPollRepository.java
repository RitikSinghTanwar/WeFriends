package com.nearmefriends.api.chat;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatPollRepository extends JpaRepository<ChatPoll, UUID> {

    List<ChatPoll> findByMessageIdIn(Collection<UUID> messageIds);

    void deleteByMessageId(UUID messageId);
}
