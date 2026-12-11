package com.nearmefriends.api.pins;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!dev-no-db")
public class ActivityPinRepository {

    public record RawActivityPin(
        UUID id,
        UUID creatorId,
        String creatorDisplayName,
        String creatorAvatarKey,
        String creatorGender,
        UUID conversationId,
        String title,
        String category,
        double exactLatitude,
        double exactLongitude,
        String areaLabel,
        double exactDistanceMeters,
        int participantCount,
        int maxParticipants,
        boolean joinedByViewer,
        Instant expiresAt,
        Instant createdAt
    ) {
    }

    private final JdbcClient jdbcClient;

    public ActivityPinRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public long countActiveByCreator(UUID creatorId, Instant now) {
        Long count = jdbcClient.sql("""
            SELECT COUNT(*) FROM status_pins
            WHERE creator_id = :creatorId AND expires_at > :now
            """)
            .param("creatorId", creatorId)
            .param("now", java.sql.Timestamp.from(now))
            .query(Long.class)
            .single();
        return count != null ? count : 0L;
    }

    public UUID insertPin(
        UUID creatorId,
        UUID conversationId,
        String title,
        String category,
        double latitude,
        double longitude,
        String areaLabel,
        int maxParticipants,
        Instant expiresAt
    ) {
        UUID pinId = jdbcClient.sql("""
            INSERT INTO status_pins (
                creator_id, conversation_id, title, category, location, area_label, max_participants, expires_at
            ) VALUES (
                :creatorId, :conversationId, :title, :category,
                ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                :areaLabel, :maxParticipants, :expiresAt
            )
            RETURNING id
            """)
            .param("creatorId", creatorId)
            .param("conversationId", conversationId)
            .param("title", title)
            .param("category", category)
            .param("lon", longitude)
            .param("lat", latitude)
            .param("areaLabel", areaLabel, java.sql.Types.VARCHAR)
            .param("maxParticipants", maxParticipants)
            .param("expiresAt", java.sql.Timestamp.from(expiresAt))
            .query(UUID.class)
            .single();

        jdbcClient.sql("""
            INSERT INTO status_pin_joins (pin_id, user_id)
            VALUES (:pinId, :userId)
            ON CONFLICT DO NOTHING
            """)
            .param("pinId", pinId)
            .param("userId", creatorId)
            .update();

        return pinId;
    }

    public Optional<RawActivityPin> findActiveById(UUID pinId, UUID viewerId, double viewerLat, double viewerLon, Instant now) {
        return jdbcClient.sql("""
            SELECT
                sp.id,
                sp.creator_id,
                COALESCE(up.display_name, u.full_name) AS creator_display_name,
                up.avatar_key,
                up.gender,
                sp.conversation_id,
                sp.title,
                sp.category,
                ST_Y(sp.location::geometry) AS exact_lat,
                ST_X(sp.location::geometry) AS exact_lon,
                sp.area_label,
                ST_Distance(
                    sp.location,
                    ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
                ) AS exact_distance_meters,
                (SELECT COUNT(*) FROM status_pin_joins j WHERE j.pin_id = sp.id) AS participant_count,
                sp.max_participants,
                EXISTS(
                    SELECT 1 FROM status_pin_joins j
                    WHERE j.pin_id = sp.id AND j.user_id = :viewerId
                ) AS joined_by_viewer,
                sp.expires_at,
                sp.created_at
            FROM status_pins sp
            JOIN users u ON u.id = sp.creator_id
            LEFT JOIN user_profiles up ON up.user_id = sp.creator_id
            WHERE sp.id = :pinId
              AND sp.expires_at > :now
              AND u.status = 'ACTIVE'
            """)
            .param("pinId", pinId)
            .param("viewerId", viewerId)
            .param("lon", viewerLon)
            .param("lat", viewerLat)
            .param("now", java.sql.Timestamp.from(now))
            .query((rs, rowNum) -> mapRow(rs))
            .optional();
    }

    public List<RawActivityPin> findActiveNearby(
        UUID viewerId,
        double viewerLat,
        double viewerLon,
        double radiusMeters,
        boolean globalScope,
        Instant now,
        int limit
    ) {
        String distanceFilter = globalScope
            ? " "
            : "\n  AND ST_DWithin(sp.location, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :radiusMeters)\n";
        String sql = """
            SELECT
                sp.id,
                sp.creator_id,
                COALESCE(up.display_name, u.full_name) AS creator_display_name,
                up.avatar_key,
                up.gender,
                sp.conversation_id,
                sp.title,
                sp.category,
                ST_Y(sp.location::geometry) AS exact_lat,
                ST_X(sp.location::geometry) AS exact_lon,
                sp.area_label,
                ST_Distance(
                    sp.location,
                    ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
                ) AS exact_distance_meters,
                (SELECT COUNT(*) FROM status_pin_joins j WHERE j.pin_id = sp.id) AS participant_count,
                sp.max_participants,
                EXISTS(
                    SELECT 1 FROM status_pin_joins j
                    WHERE j.pin_id = sp.id AND j.user_id = :viewerId
                ) AS joined_by_viewer,
                sp.expires_at,
                sp.created_at
            FROM status_pins sp
            JOIN users u ON u.id = sp.creator_id
            LEFT JOIN user_profiles up ON up.user_id = sp.creator_id
            WHERE sp.expires_at > :now
              AND u.status = 'ACTIVE'
              AND NOT EXISTS (
                  SELECT 1 FROM user_blocks ub
                  WHERE (ub.blocker_id = :viewerId AND ub.blocked_id = sp.creator_id)
                     OR (ub.blocker_id = sp.creator_id AND ub.blocked_id = :viewerId)
              )
            """ + distanceFilter + "\nORDER BY sp.created_at DESC\nLIMIT :limit";

        return jdbcClient.sql(sql)
            .param("viewerId", viewerId)
            .param("lon", viewerLon)
            .param("lat", viewerLat)
            .param("radiusMeters", radiusMeters)
            .param("now", java.sql.Timestamp.from(now))
            .param("limit", limit)
            .query((rs, rowNum) -> mapRow(rs))
            .list();
    }

    public void addJoin(UUID pinId, UUID userId) {
        jdbcClient.sql("""
            INSERT INTO status_pin_joins (pin_id, user_id)
            VALUES (:pinId, :userId)
            ON CONFLICT DO NOTHING
            """)
            .param("pinId", pinId)
            .param("userId", userId)
            .update();
    }

    public int countJoins(UUID pinId) {
        Integer count = jdbcClient.sql("SELECT COUNT(*) FROM status_pin_joins WHERE pin_id = :pinId")
            .param("pinId", pinId)
            .query(Integer.class)
            .single();
        return count != null ? count : 0;
    }

    public Optional<UUID> findConversationIdByIdAndCreator(UUID pinId, UUID creatorId) {
        return jdbcClient.sql("""
            SELECT conversation_id FROM status_pins
            WHERE id = :pinId AND creator_id = :creatorId AND conversation_id IS NOT NULL
            """)
            .param("pinId", pinId)
            .param("creatorId", creatorId)
            .query(UUID.class)
            .optional();
    }

    public List<UUID> findExpiredConversationIds(Instant now) {
        return jdbcClient.sql("""
            SELECT DISTINCT conversation_id FROM status_pins
            WHERE expires_at <= :now AND conversation_id IS NOT NULL
            """)
            .param("now", java.sql.Timestamp.from(now))
            .query(UUID.class)
            .list();
    }

    public int deletePinConversation(UUID conversationId) {
        return jdbcClient.sql("""
            DELETE FROM conversations
            WHERE id = :convId AND type = 'GROUP' AND direct_pair_key LIKE 'pin:%'
            """)
            .param("convId", conversationId)
            .update();
    }

    public int deleteOrphanPinConversations() {
        return jdbcClient.sql("""
            DELETE FROM conversations c
            WHERE c.type = 'GROUP'
              AND c.direct_pair_key LIKE 'pin:%'
              AND NOT EXISTS (
                  SELECT 1 FROM status_pins sp WHERE sp.conversation_id = c.id
              )
            """)
            .update();
    }

    public int updatePin(
        UUID pinId,
        UUID creatorId,
        String title,
        String category,
        double latitude,
        double longitude,
        String areaLabel,
        int maxParticipants,
        Instant expiresAt,
        Instant now
    ) {
        return jdbcClient.sql("""
            UPDATE status_pins
            SET title = :title,
                category = :category,
                location = ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                area_label = :areaLabel,
                max_participants = :maxParticipants,
                expires_at = :expiresAt
            WHERE id = :pinId
              AND creator_id = :creatorId
              AND expires_at > :now
            """)
            .param("pinId", pinId)
            .param("creatorId", creatorId)
            .param("title", title)
            .param("category", category)
            .param("lon", longitude)
            .param("lat", latitude)
            .param("areaLabel", areaLabel, java.sql.Types.VARCHAR)
            .param("maxParticipants", maxParticipants)
            .param("expiresAt", java.sql.Timestamp.from(expiresAt))
            .param("now", java.sql.Timestamp.from(now))
            .update();
    }

    public int deleteByIdAndCreator(UUID pinId, UUID creatorId) {
        return jdbcClient.sql("DELETE FROM status_pins WHERE id = :pinId AND creator_id = :creatorId")
            .param("pinId", pinId)
            .param("creatorId", creatorId)
            .update();
    }

    public int deleteExpired(Instant now) {
        return jdbcClient.sql("DELETE FROM status_pins WHERE expires_at <= :now")
            .param("now", java.sql.Timestamp.from(now))
            .update();
    }

    private static RawActivityPin mapRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new RawActivityPin(
            rs.getObject("id", UUID.class),
            rs.getObject("creator_id", UUID.class),
            rs.getString("creator_display_name"),
            rs.getString("avatar_key"),
            rs.getString("gender"),
            rs.getObject("conversation_id", UUID.class),
            rs.getString("title"),
            rs.getString("category"),
            rs.getDouble("exact_lat"),
            rs.getDouble("exact_lon"),
            rs.getString("area_label"),
            rs.getDouble("exact_distance_meters"),
            rs.getInt("participant_count"),
            rs.getInt("max_participants"),
            rs.getBoolean("joined_by_viewer"),
            rs.getTimestamp("expires_at").toInstant(),
            rs.getTimestamp("created_at").toInstant()
        );
    }
}
