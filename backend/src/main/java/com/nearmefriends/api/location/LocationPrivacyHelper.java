package com.nearmefriends.api.location;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * Enforces non-negotiable location privacy invariants:
 * - Never returns exact GPS coordinates for other users
 * - Applies a 500m minimum distance floor and 100m rounding
 * - Snaps map coordinates to a coarse cell with deterministic hourly jitter
 *   to prevent multi-query trilateration.
 */
public final class LocationPrivacyHelper {

    private static final double MIN_DISPLAY_METERS = 500.0;
    private static final double GRID_STEP_DEGREES = 0.004; // ~440m at equator
    private static final double JITTER_RANGE_DEGREES = 0.0025; // ~275m

    public record SafeCoordinates(double latitude, double longitude) {
    }

    private LocationPrivacyHelper() {
    }

    public static int coarsenDistanceMeters(double exactMeters) {
        if (exactMeters <= MIN_DISPLAY_METERS) {
            return (int) MIN_DISPLAY_METERS;
        }
        return (int) (Math.round(exactMeters / 100.0) * 100);
    }

    public static String formatApproximateDistance(int coarsenedMeters) {
        if (coarsenedMeters <= (int) MIN_DISPLAY_METERS) {
            return "Within ~500 m";
        }
        double km = coarsenedMeters / 1000.0;
        return String.format("~%.1f km away", km);
    }

    public static SafeCoordinates privacySafePoint(UUID targetUserId, double exactLat, double exactLon, Instant now) {
        double snappedLat = Math.round(exactLat / GRID_STEP_DEGREES) * GRID_STEP_DEGREES;
        double snappedLon = Math.round(exactLon / GRID_STEP_DEGREES) * GRID_STEP_DEGREES;

        long hourBucket = now.truncatedTo(ChronoUnit.HOURS).getEpochSecond();
        byte[] hash = sha256(targetUserId + ":" + hourBucket);

        double latUnit = ((hash[0] & 0xFF) / 255.0) * 2.0 - 1.0;
        double lonUnit = ((hash[1] & 0xFF) / 255.0) * 2.0 - 1.0;

        double safeLat = clamp(snappedLat + latUnit * JITTER_RANGE_DEGREES, -85.0, 85.0);
        double safeLon = clamp(snappedLon + lonUnit * JITTER_RANGE_DEGREES, -180.0, 180.0);
        return new SafeCoordinates(round4(safeLat), round4(safeLon));
    }

    private static byte[] sha256(String input) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    private static double round4(double value) {
        return Math.round(value * 10_000.0) / 10_000.0;
    }
}

