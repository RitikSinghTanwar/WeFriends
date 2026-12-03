package com.nearmefriends.api.interest;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterestRepository extends JpaRepository<Interest, UUID> {
    List<Interest> findAllByIsActiveTrueOrderByCategoryAscNameAsc();

    List<Interest> findAllByOrderByCategoryAscNameAsc();

    List<Interest> findAllByIdInAndIsActiveTrue(List<UUID> ids);

    boolean existsBySlugIgnoreCase(String slug);

    boolean existsByNameIgnoreCase(String name);
}

