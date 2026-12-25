package com.nearmefriends.api.sketchmatch;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MysterySketchRepository extends JpaRepository<MysterySketchSession, UUID> {

    @Query("""
        SELECT s FROM MysterySketchSession s
        WHERE (s.playerAId = :userId OR s.playerBId = :userId)
          AND s.status IN (
              com.nearmefriends.api.sketchmatch.MysterySketchStatus.WAITING,
              com.nearmefriends.api.sketchmatch.MysterySketchStatus.DRAWING,
              com.nearmefriends.api.sketchmatch.MysterySketchStatus.VOTING
          )
          AND s.expiresAt > :now
        ORDER BY s.updatedAt DESC
        """)
    List<MysterySketchSession> findActiveForUser(
        @Param("userId") UUID userId,
        @Param("now") Instant now
    );

    @Query("""
        SELECT s FROM MysterySketchSession s
        WHERE s.status = com.nearmefriends.api.sketchmatch.MysterySketchStatus.WAITING
          AND s.playerBId IS NULL
          AND s.playerAId <> :userId
          AND s.expiresAt > :now
        ORDER BY s.createdAt ASC
        """)
    List<MysterySketchSession> findOpenWaitingSessions(
        @Param("userId") UUID userId,
        @Param("now") Instant now
    );

    @Query("""
        SELECT (COUNT(s) > 0) FROM MysterySketchSession s
        WHERE s.status = com.nearmefriends.api.sketchmatch.MysterySketchStatus.REVEALED
          AND (
              (s.playerAId = :userOneId AND s.playerBId = :userTwoId)
              OR (s.playerAId = :userTwoId AND s.playerBId = :userOneId)
          )
        """)
    boolean existsRevealedBetween(
        @Param("userOneId") UUID userOneId,
        @Param("userTwoId") UUID userTwoId
    );

    @Modifying
    @Query("""
        UPDATE MysterySketchSession s
        SET s.status = com.nearmefriends.api.sketchmatch.MysterySketchStatus.VOTING,
            s.updatedAt = :now
        WHERE s.status = com.nearmefriends.api.sketchmatch.MysterySketchStatus.DRAWING
          AND s.drawingEndsAt IS NOT NULL
          AND s.drawingEndsAt <= :now
        """)
    int advanceElapsedDrawingsToVoting(@Param("now") Instant now);

    @Modifying
    @Query("""
        UPDATE MysterySketchSession s
        SET s.status = com.nearmefriends.api.sketchmatch.MysterySketchStatus.EXPIRED,
            s.updatedAt = :now
        WHERE s.status IN (
            com.nearmefriends.api.sketchmatch.MysterySketchStatus.WAITING,
            com.nearmefriends.api.sketchmatch.MysterySketchStatus.DRAWING,
            com.nearmefriends.api.sketchmatch.MysterySketchStatus.VOTING
        )
          AND s.expiresAt <= :now
        """)
    int expireElapsedSessions(@Param("now") Instant now);
}
