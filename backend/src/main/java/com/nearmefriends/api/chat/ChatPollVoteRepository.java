package com.nearmefriends.api.chat;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatPollVoteRepository extends JpaRepository<ChatPollVote, ChatPollVoteId> {

    List<ChatPollVote> findByIdPollIdIn(Collection<UUID> pollIds);

    List<ChatPollVote> findByIdPollId(UUID pollId);

    void deleteByIdPollIdAndIdUserId(UUID pollId, UUID userId);
}
