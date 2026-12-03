package com.nearmefriends.api.location;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LocationPrivacyHelperTest {

    @Test
    void appliesMinimum500mFloorAnd100mRounding() {
        assertEquals(500, LocationPrivacyHelper.coarsenDistanceMeters(42.0));
        assertEquals(500, LocationPrivacyHelper.coarsenDistanceMeters(500.0));
        assertEquals(1200, LocationPrivacyHelper.coarsenDistanceMeters(1234.0));
        assertEquals("Within ~500 m", LocationPrivacyHelper.formatApproximateDistance(500));
        assertEquals("~1.2 km away", LocationPrivacyHelper.formatApproximateDistance(1200));
    }

    @Test
    void privacySafePointDoesNotExposeExactCoordinatesAndIsDeterministicWithinHour() {
        UUID targetId = UUID.randomUUID();
        double exactLat = 12.9716123;
        double exactLon = 77.5945627;
        Instant t1 = Instant.parse("2026-12-03T10:15:00Z");
        Instant t2 = Instant.parse("2026-12-03T10:45:00Z");

        var p1 = LocationPrivacyHelper.privacySafePoint(targetId, exactLat, exactLon, t1);
        var p2 = LocationPrivacyHelper.privacySafePoint(targetId, exactLat, exactLon, t2);

        assertEquals(p1, p2);
        assertNotEquals(exactLat, p1.latitude());
        assertNotEquals(exactLon, p1.longitude());
        assertTrue(Math.abs(p1.latitude() - exactLat) < 0.01);
        assertTrue(Math.abs(p1.longitude() - exactLon) < 0.01);
    }
}

