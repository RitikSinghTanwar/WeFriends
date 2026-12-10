package com.nearmefriends.api.location;

import com.nearmefriends.api.location.LocationDtos.DeadZoneView;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!dev-no-db")
public class LocationDeadZoneRepository {

    private final JdbcClient jdbcClient;

    public LocationDeadZoneRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<DeadZoneView> findByUserId(UUID userId) {
        return jdbcClient.sql("""
            SELECT
                id,
                label,
                ST_Y(center::geometry) AS latitude,
                ST_X(center::geometry) AS longitude,
                radius_meters,
                enabled,
                created_at
            FROM location_dead_zones
            WHERE user_id = :userId
            ORDER BY created_at DESC
            """)
            .param("userId", userId)
            .query((rs, rowNum) -> new DeadZoneView(
                rs.getObject("id", UUID.class),
                rs.getString("label"),
                rs.getDouble("latitude"),
                rs.getDouble("longitude"),
                rs.getInt("radius_meters"),
                rs.getBoolean("enabled"),
                rs.getTimestamp("created_at").toInstant()
            ))
            .list();
    }

    public long countByUserId(UUID userId) {
        Long count = jdbcClient.sql("SELECT COUNT(*) FROM location_dead_zones WHERE user_id = :userId")
            .param("userId", userId)
            .query(Long.class)
            .single();
        return count != null ? count : 0L;
    }

    public DeadZoneView insert(
        UUID userId,
        String label,
        double latitude,
        double longitude,
        int radiusMeters
    ) {
        return jdbcClient.sql("""
            INSERT INTO location_dead_zones (user_id, label, center, radius_meters, enabled)
            VALUES (
                :userId,
                :label,
                ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                :radiusMeters,
                TRUE
            )
            RETURNING
                id,
                label,
                ST_Y(center::geometry) AS latitude,
                ST_X(center::geometry) AS longitude,
                radius_meters,
                enabled,
                created_at
            """)
            .param("userId", userId)
            .param("label", label)
            .param("lon", longitude)
            .param("lat", latitude)
            .param("radiusMeters", radiusMeters)
            .query((rs, rowNum) -> new DeadZoneView(
                rs.getObject("id", UUID.class),
                rs.getString("label"),
                rs.getDouble("latitude"),
                rs.getDouble("longitude"),
                rs.getInt("radius_meters"),
                rs.getBoolean("enabled"),
                rs.getTimestamp("created_at").toInstant()
            ))
            .single();
    }

    public Optional<String> findMatchingEnabledZoneLabel(UUID userId, double latitude, double longitude) {
        return jdbcClient.sql("""
            SELECT label
            FROM location_dead_zones
            WHERE user_id = :userId
              AND enabled = TRUE
              AND ST_DWithin(
                    center,
                    ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                    radius_meters
                  )
            ORDER BY created_at ASC
            LIMIT 1
            """)
            .param("userId", userId)
            .param("lon", longitude)
            .param("lat", latitude)
            .query(String.class)
            .optional();
    }

    public Optional<DeadZoneView> toggleEnabled(UUID userId, UUID zoneId) {
        return jdbcClient.sql("""
            UPDATE location_dead_zones
            SET enabled = NOT enabled
            WHERE id = :zoneId AND user_id = :userId
            RETURNING
                id,
                label,
                ST_Y(center::geometry) AS latitude,
                ST_X(center::geometry) AS longitude,
                radius_meters,
                enabled,
                created_at
            """)
            .param("zoneId", zoneId)
            .param("userId", userId)
            .query((rs, rowNum) -> new DeadZoneView(
                rs.getObject("id", UUID.class),
                rs.getString("label"),
                rs.getDouble("latitude"),
                rs.getDouble("longitude"),
                rs.getInt("radius_meters"),
                rs.getBoolean("enabled"),
                rs.getTimestamp("created_at").toInstant()
            ))
            .optional();
    }

    public int deleteByIdAndUserId(UUID userId, UUID zoneId) {
        return jdbcClient.sql("DELETE FROM location_dead_zones WHERE id = :zoneId AND user_id = :userId")
            .param("zoneId", zoneId)
            .param("userId", userId)
            .update();
    }
}
