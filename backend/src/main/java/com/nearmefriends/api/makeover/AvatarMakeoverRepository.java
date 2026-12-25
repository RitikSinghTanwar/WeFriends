package com.nearmefriends.api.makeover;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AvatarMakeoverRepository extends JpaRepository<AvatarMakeover, UUID> {

    List<AvatarMakeover> findByTargetUserIdAndStatusOrderByCreatedAtDesc(
        UUID targetUserId,
        AvatarMakeoverStatus status
    );

    Optional<AvatarMakeover> findFirstByTargetUserIdAndArtistUserIdAndStatus(
        UUID targetUserId,
        UUID artistUserId,
        AvatarMakeoverStatus status
    );

    @Query("""
        SELECT m FROM AvatarMakeover m
        WHERE m.targetUserId = :targetUserId
          AND m.status = com.nearmefriends.api.makeover.AvatarMakeoverStatus.ACTIVE
          AND (m.expiresAt IS NULL OR m.expiresAt > :now)
        ORDER BY m.updatedAt DESC
        """)
    List<AvatarMakeover> findCurrentActiveForUser(
        @Param("targetUserId") UUID targetUserId,
        @Param("now") Instant now
    );

    @Query("""
        SELECT m FROM AvatarMakeover m
        WHERE m.status = com.nearmefriends.api.makeover.AvatarMakeoverStatus.ACTIVE
          AND m.expiresAt IS NOT NULL
          AND m.expiresAt > :now
        ORDER BY m.updatedAt DESC
        """)
    List<AvatarMakeover> findAllCurrentlyActive(@Param("now") Instant now);

    @Modifying
    @Query("""
        UPDATE AvatarMakeover m
        SET m.status = com.nearmefriends.api.makeover.AvatarMakeoverStatus.EXPIRED,
            m.updatedAt = :now
        WHERE m.status = com.nearmefriends.api.makeover.AvatarMakeoverStatus.ACTIVE
          AND m.expiresAt IS NOT NULL
          AND m.expiresAt <= :now
        """)
    int expireElapsedMakeovers(@Param("now") Instant now);
}
