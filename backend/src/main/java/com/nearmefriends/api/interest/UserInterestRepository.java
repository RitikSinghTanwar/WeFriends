package com.nearmefriends.api.interest;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UserInterestRepository extends JpaRepository<UserInterest, UserInterestId> {

    @Query("""
        SELECT i FROM Interest i
        JOIN UserInterest ui ON ui.interestId = i.id
        WHERE ui.userId = :userId AND i.isActive = true
        ORDER BY i.category ASC, i.name ASC
        """)
    List<Interest> findActiveInterestsByUserId(UUID userId);

    void deleteByUserId(UUID userId);
}

