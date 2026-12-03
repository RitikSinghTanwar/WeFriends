package com.nearmefriends.api.location;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Uses PostGIS GEOGRAPHY(POINT, 4326) directly via JdbcClient so exact spatial
 * functions (ST_SetSRID, ST_MakePoint, ST_Y, ST_X) execute without extra spatial dialects.
 */
@Repository
@Profile("!dev-no-db")
public class UserLocationRepository {

    public record ActiveUserLocation(
        UUID userId,
        double latitude,
        double longitude,
        Instant expiresAt,
        Instant updatedAt
    ) {
    }

    private final JdbcClient jdbcClient;

    public UserLocationRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public void upsertLocation(
        UUID userId,
        double latitude,
        double longitude,
        Integer accuracyMeters,
        Instant updatedAt,
        Instant expiresAt
    ) {
        jdbcClient.sql("""
            INSERT INTO user_locations (user_id, location, accuracy_meters, updated_at, expires_at)
            VALUES (:userId, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :accuracy, :updatedAt, :expiresAt)
            ON CONFLICT (user_id) DO UPDATE SET
                location = EXCLUDED.location,
                accuracy_meters = EXCLUDED.accuracy_meters,
                updated_at = EXCLUDED.updated_at,
                expires_at = EXCLUDED.expires_at
            """)
            .param("userId", userId)
            .param("lon", longitude)
            .param("lat", latitude)
            .param("accuracy", accuracyMeters)
            .param("updatedAt", java.sql.Timestamp.from(updatedAt))
            .param("expiresAt", java.sql.Timestamp.from(expiresAt))
            .update();
    }

    public Optional<ActiveUserLocation> findActiveLocation(UUID userId, Instant now) {
        return jdbcClient.sql("""
            SELECT
                user_id,
                ST_Y(location::geometry) AS latitude,
                ST_X(location::geometry) AS longitude,
                expires_at,
                updated_at
            FROM user_locations
            WHERE user_id = :userId AND expires_at > :now
            """)
            .param("userId", userId)
            .param("now", java.sql.Timestamp.from(now))
            .query((rs, rowNum) -> new ActiveUserLocation(
                rs.getObject("user_id", UUID.class),
                rs.getDouble("latitude"),
                rs.getDouble("longitude"),
                rs.getTimestamp("expires_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant()
            ))
            .optional();
    }

    public void deleteByUserId(UUID userId) {
        jdbcClient.sql("DELETE FROM user_locations WHERE user_id = :userId")
            .param("userId", userId)
            .update();
    }

    public int deleteExpired(Instant now) {
        return jdbcClient.sql("DELETE FROM user_locations WHERE expires_at <= :now")
            .param("now", java.sql.Timestamp.from(now))
            .update();
    }
}

