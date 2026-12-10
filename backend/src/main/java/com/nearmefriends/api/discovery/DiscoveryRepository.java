package com.nearmefriends.api.discovery;

import com.nearmefriends.api.profile.ProfileVisibility;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!dev-no-db")
public class DiscoveryRepository {

    public record RawNearbyCandidate(
        UUID userId,
        String displayName,
        LocalDate dateOfBirth,
        boolean showAge,
        String bio,
        String avatarKey,
        String areaLabel,
        String city,
        String availabilityStatus,
        ProfileVisibility profileVisibility,
        double exactLatitude,
        double exactLongitude,
        double exactDistanceMeters,
        String gender,
        String profession,
        String education,
        List<String> languages,
        String viewerReaction,
        String username
    ) {
        public RawNearbyCandidate(
            UUID userId,
            String displayName,
            LocalDate dateOfBirth,
            boolean showAge,
            String bio,
            String avatarKey,
            String areaLabel,
            String city,
            String availabilityStatus,
            ProfileVisibility profileVisibility,
            double exactLatitude,
            double exactLongitude,
            double exactDistanceMeters,
            String gender,
            String profession,
            String education,
            List<String> languages,
            String viewerReaction
        ) {
            this(
                userId,
                displayName,
                dateOfBirth,
                showAge,
                bio,
                avatarKey,
                areaLabel,
                city,
                availabilityStatus,
                profileVisibility,
                exactLatitude,
                exactLongitude,
                exactDistanceMeters,
                gender,
                profession,
                education,
                languages,
                viewerReaction,
                null
            );
        }

        public RawNearbyCandidate(
            UUID userId,
            String displayName,
            LocalDate dateOfBirth,
            boolean showAge,
            String bio,
            String avatarKey,
            String areaLabel,
            String city,
            String availabilityStatus,
            ProfileVisibility profileVisibility,
            double exactLatitude,
            double exactLongitude,
            double exactDistanceMeters
        ) {
            this(
                userId,
                displayName,
                dateOfBirth,
                showAge,
                bio,
                avatarKey,
                areaLabel,
                city,
                availabilityStatus,
                profileVisibility,
                exactLatitude,
                exactLongitude,
                exactDistanceMeters,
                null,
                null,
                null,
                List.of(),
                null,
                null
            );
        }
    }

    public record RawDirectoryCandidate(
        UUID userId,
        String displayName,
        String gender,
        LocalDate dateOfBirth,
        boolean showAge,
        String bio,
        String avatarKey,
        String areaLabel,
        String city,
        ProfileVisibility profileVisibility
    ) {
    }

    private final JdbcClient jdbcClient;

    public DiscoveryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<RawNearbyCandidate> findNearbyCandidates(
        UUID viewerId,
        double viewerLat,
        double viewerLon,
        double radiusMeters,
        Instant now,
        int limit
    ) {
        return findNearbyCandidates(viewerId, viewerLat, viewerLon, radiusMeters, now, limit, false);
    }

    public List<RawNearbyCandidate> findNearbyCandidates(
        UUID viewerId,
        double viewerLat,
        double viewerLon,
        double radiusMeters,
        Instant now,
        int limit,
        boolean globalScope
    ) {
        String sql = globalScope
            ? """
            SELECT
                u.id AS user_id,
                COALESCE(up.display_name, u.full_name) AS display_name,
                u.date_of_birth,
                COALESCE(up.show_age, TRUE) AS show_age,
                up.bio,
                up.avatar_key,
                up.area_label,
                COALESCE(up.city, u.city) AS city,
                up.availability_status,
                COALESCE(ps.profile_visibility, 'PUBLIC_NEARBY') AS profile_visibility,
                COALESCE(ST_Y(ul.location::geometry), 0.0) AS exact_lat,
                COALESCE(ST_X(ul.location::geometry), 0.0) AS exact_lon,
                CASE
                    WHEN ul.location IS NOT NULL THEN ST_Distance(
                        ul.location,
                        ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
                    )
                    ELSE -1.0
                END AS exact_distance_meters,
                up.gender,
                up.profession,
                up.education,
                COALESCE((
                    SELECT string_agg(val, E'\\n')
                    FROM jsonb_array_elements_text(COALESCE(up.languages, '[]'::jsonb)) val
                ), '') AS languages_joined,
                pr.reaction AS viewer_reaction,
                u.username AS username
            FROM users u
            LEFT JOIN user_locations ul ON ul.user_id = u.id AND ul.expires_at > :now
            LEFT JOIN location_sharing_preferences lsp ON lsp.user_id = u.id
            LEFT JOIN user_profiles up ON up.user_id = u.id
            LEFT JOIN privacy_settings ps ON ps.user_id = u.id
            LEFT JOIN profile_reactions pr ON pr.actor_id = :viewerId AND pr.target_user_id = u.id
            WHERE u.id <> :viewerId
              AND u.status = 'ACTIVE'
              AND COALESCE(ps.discoverable, TRUE) = TRUE
              AND COALESCE(ps.profile_visibility, 'PUBLIC_NEARBY') <> 'PRIVATE'
              AND NOT EXISTS (
                  SELECT 1 FROM user_blocks ub
                  WHERE (ub.blocker_id = :viewerId AND ub.blocked_id = u.id)
                     OR (ub.blocker_id = u.id AND ub.blocked_id = :viewerId)
              )
            ORDER BY (pr.reaction IS NULL) DESC,
                     CASE WHEN ul.location IS NOT NULL THEN 0 ELSE 1 END ASC,
                     exact_distance_meters ASC,
                     u.created_at DESC
            LIMIT :limit
            """
            : """
            SELECT
                u.id AS user_id,
                COALESCE(up.display_name, u.full_name) AS display_name,
                u.date_of_birth,
                COALESCE(up.show_age, TRUE) AS show_age,
                up.bio,
                up.avatar_key,
                up.area_label,
                COALESCE(up.city, u.city) AS city,
                up.availability_status,
                COALESCE(ps.profile_visibility, 'PUBLIC_NEARBY') AS profile_visibility,
                ST_Y(ul.location::geometry) AS exact_lat,
                ST_X(ul.location::geometry) AS exact_lon,
                ST_Distance(
                    ul.location,
                    ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
                ) AS exact_distance_meters,
                up.gender,
                up.profession,
                up.education,
                COALESCE((
                    SELECT string_agg(val, E'\\n')
                    FROM jsonb_array_elements_text(COALESCE(up.languages, '[]'::jsonb)) val
                ), '') AS languages_joined,
                pr.reaction AS viewer_reaction,
                u.username AS username
            FROM user_locations ul
            JOIN users u ON u.id = ul.user_id
            JOIN location_sharing_preferences lsp ON lsp.user_id = u.id
            LEFT JOIN user_profiles up ON up.user_id = u.id
            LEFT JOIN privacy_settings ps ON ps.user_id = u.id
            LEFT JOIN profile_reactions pr ON pr.actor_id = :viewerId AND pr.target_user_id = u.id
            WHERE u.id <> :viewerId
              AND u.status = 'ACTIVE'
              AND ul.expires_at > :now
              AND lsp.is_sharing_enabled = TRUE
              AND COALESCE(ps.discoverable, TRUE) = TRUE
              AND COALESCE(ps.profile_visibility, 'PUBLIC_NEARBY') <> 'PRIVATE'
              AND NOT EXISTS (
                  SELECT 1 FROM user_blocks ub
                  WHERE (ub.blocker_id = :viewerId AND ub.blocked_id = u.id)
                     OR (ub.blocker_id = u.id AND ub.blocked_id = :viewerId)
              )
              AND ST_DWithin(
                    ul.location,
                    ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                    :radiusMeters
                  )
            ORDER BY (pr.reaction IS NULL) DESC, exact_distance_meters ASC
            LIMIT :limit
            """;

        return jdbcClient.sql(sql)
            .param("viewerId", viewerId)
            .param("lon", viewerLon)
            .param("lat", viewerLat)
            .param("radiusMeters", radiusMeters)
            .param("now", java.sql.Timestamp.from(now))
            .param("limit", limit)
            .query((rs, rowNum) -> {
                String langsRaw = rs.getString("languages_joined");
                List<String> languages = (langsRaw == null || langsRaw.isBlank())
                    ? List.of()
                    : List.of(langsRaw.split("\n"));
                return new RawNearbyCandidate(
                    rs.getObject("user_id", UUID.class),
                    rs.getString("display_name"),
                    rs.getDate("date_of_birth").toLocalDate(),
                    rs.getBoolean("show_age"),
                    rs.getString("bio"),
                    rs.getString("avatar_key"),
                    rs.getString("area_label"),
                    rs.getString("city"),
                    rs.getString("availability_status"),
                    ProfileVisibility.valueOf(rs.getString("profile_visibility")),
                    rs.getDouble("exact_lat"),
                    rs.getDouble("exact_lon"),
                    rs.getDouble("exact_distance_meters"),
                    rs.getString("gender"),
                    rs.getString("profession"),
                    rs.getString("education"),
                    languages,
                    rs.getString("viewer_reaction"),
                    rs.getString("username")
                );
            })
            .list();
    }

    public boolean isActiveUser(UUID userId) {
        Integer count = jdbcClient.sql("""
            SELECT COUNT(*) FROM users WHERE id = :userId AND status = 'ACTIVE'
            """)
            .param("userId", userId)
            .query(Integer.class)
            .single();
        return count != null && count > 0;
    }

    public void upsertProfileReaction(UUID actorId, UUID targetUserId, String reaction) {
        jdbcClient.sql("""
            INSERT INTO profile_reactions (actor_id, target_user_id, reaction, created_at, updated_at)
            VALUES (:actorId, :targetUserId, :reaction, NOW(), NOW())
            ON CONFLICT (actor_id, target_user_id)
            DO UPDATE SET reaction = EXCLUDED.reaction, updated_at = NOW()
            """)
            .param("actorId", actorId)
            .param("targetUserId", targetUserId)
            .param("reaction", reaction)
            .update();
    }

    public List<RawDirectoryCandidate> findDiscoverablePeople(
        UUID viewerId,
        String query,
        int limit
    ) {
        String rawTrimmed = query != null ? query.trim() : "";
        String trimmed = rawTrimmed.startsWith("@") ? rawTrimmed.substring(1).trim() : rawTrimmed;
        String likePattern = trimmed.isEmpty() ? "" : "%" + trimmed.toLowerCase() + "%";
        return jdbcClient.sql("""
            SELECT
                u.id AS user_id,
                COALESCE(up.display_name, u.full_name) AS display_name,
                up.gender,
                u.date_of_birth,
                COALESCE(up.show_age, TRUE) AS show_age,
                up.bio,
                up.avatar_key,
                up.area_label,
                COALESCE(up.city, u.city) AS city,
                COALESCE(ps.profile_visibility, 'PUBLIC_NEARBY') AS profile_visibility
            FROM users u
            LEFT JOIN user_profiles up ON up.user_id = u.id
            LEFT JOIN privacy_settings ps ON ps.user_id = u.id
            WHERE u.id <> :viewerId
              AND u.status = 'ACTIVE'
              AND COALESCE(ps.discoverable, TRUE) = TRUE
              AND COALESCE(ps.profile_visibility, 'PUBLIC_NEARBY') <> 'PRIVATE'
              AND NOT EXISTS (
                  SELECT 1 FROM user_blocks ub
                  WHERE (ub.blocker_id = :viewerId AND ub.blocked_id = u.id)
                     OR (ub.blocker_id = u.id AND ub.blocked_id = :viewerId)
              )
              AND (
                  :exactQuery = ''
                  OR LOWER(COALESCE(up.display_name, u.full_name)) LIKE :likePattern
                  OR LOWER(u.full_name) LIKE :likePattern
                  OR LOWER(COALESCE(u.username, '')) LIKE :likePattern
                  OR LOWER(COALESCE(up.area_label, '')) LIKE :likePattern
                  OR LOWER(COALESCE(up.city, u.city, '')) LIKE :likePattern
                  OR LOWER(COALESCE(up.bio, '')) LIKE :likePattern
                  OR LOWER(u.email) = LOWER(:exactQuery)
              )
            ORDER BY u.created_at DESC
            LIMIT :limit
            """)
            .param("viewerId", viewerId)
            .param("exactQuery", trimmed)
            .param("likePattern", likePattern)
            .param("limit", limit)
            .query((rs, rowNum) -> new RawDirectoryCandidate(
                rs.getObject("user_id", UUID.class),
                rs.getString("display_name"),
                rs.getString("gender"),
                rs.getDate("date_of_birth").toLocalDate(),
                rs.getBoolean("show_age"),
                rs.getString("bio"),
                rs.getString("avatar_key"),
                rs.getString("area_label"),
                rs.getString("city"),
                ProfileVisibility.valueOf(rs.getString("profile_visibility"))
            ))
            .list();
    }

    public Map<UUID, List<String>> findInterestNamesByUserIds(List<UUID> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, List<String>> result = new HashMap<>();
        jdbcClient.sql("""
            SELECT ui.user_id, i.name
            FROM user_interests ui
            JOIN interests i ON i.id = ui.interest_id
            WHERE ui.user_id IN (:userIds) AND i.is_active = TRUE
            ORDER BY i.name ASC
            """)
            .param("userIds", userIds)
            .query((rs) -> {
                UUID uid = rs.getObject("user_id", UUID.class);
                String name = rs.getString("name");
                result.computeIfAbsent(uid, k -> new ArrayList<>()).add(name);
            });
        return result;
    }
}

