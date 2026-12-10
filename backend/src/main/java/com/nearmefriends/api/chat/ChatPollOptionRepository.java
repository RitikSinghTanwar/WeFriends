package com.nearmefriends.api.chat;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatPollOptionRepository extends JpaRepository<ChatPollOption, UUID> {

    List<ChatPollOption> findByPollIdOrderBySortOrderAsc(UUID pollId);

    List<ChatPollOption> findByPollIdInOrderBySortOrderAsc(Collection<UUID> pollIds);
}
