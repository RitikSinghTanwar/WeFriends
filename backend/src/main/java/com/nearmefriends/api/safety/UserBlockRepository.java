package com.nearmefriends.api.safety;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserBlockRepository extends JpaRepository<UserBlock, UserBlockId> {

    @Query("""
        SELECT COUNT(ub) > 0 FROM UserBlock ub
        WHERE (ub.id.blockerId = :userA AND ub.id.blockedId = :userB)
           OR (ub.id.blockerId = :userB AND ub.id.blockedId = :userA)
        """)
    boolean existsBlockBetween(@Param("userA") UUID userA, @Param("userB") UUID userB);

    List<UserBlock> findByIdBlockerIdOrderByCreatedAtDesc(UUID blockerId);
}
