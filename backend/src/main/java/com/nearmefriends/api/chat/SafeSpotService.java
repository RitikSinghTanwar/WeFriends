package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.SafeSpotSuggestion;
import com.nearmefriends.api.chat.ChatDtos.SafeSpotsResponse;
import com.nearmefriends.api.location.LocationPrivacyHelper;
import com.nearmefriends.api.location.UserLocationRepository;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.user.UserRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Computes a blind midpoint between two conversation participants and retrieves
 * nearby public meeting venues (cafes, parks, libraries) without ever returning
 * either participant's raw GPS coordinates to the other user.
 */
@Service
public class SafeSpotService {

    private static final Logger log = LoggerFactory.getLogger(SafeSpotService.class);
    private static final String OVERPASS_URL = "https://overpass-api.de/api/interpreter";
    private static final double DEFAULT_LAT = 12.9716;
    private static final double DEFAULT_LON = 77.5946;

    private static final Map<String, double[]> CITY_COORDS = Map.ofEntries(
        Map.entry("bengaluru", new double[] { 12.9716, 77.5946 }),
        Map.entry("bangalore", new double[] { 12.9716, 77.5946 }),
        Map.entry("mumbai", new double[] { 19.0760, 72.8777 }),
        Map.entry("delhi", new double[] { 28.6139, 77.2090 }),
        Map.entry("new delhi", new double[] { 28.6139, 77.2090 }),
        Map.entry("hyderabad", new double[] { 17.3850, 78.4867 }),
        Map.entry("chennai", new double[] { 13.0827, 80.2707 }),
        Map.entry("pune", new double[] { 18.5204, 73.8567 }),
        Map.entry("kolkata", new double[] { 22.5726, 88.3639 }),
        Map.entry("ahmedabad", new double[] { 23.0225, 72.5714 }),
        Map.entry("jaipur", new double[] { 26.9124, 75.7873 }),
        Map.entry("kochi", new double[] { 9.9312, 76.2673 }),
        Map.entry("ranchi", new double[] { 23.3441, 85.3096 })
    );

    private final UserLocationRepository locationRepository;
    private final UserProfileRepository profileRepository;
    private final UserRepository userRepository;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public SafeSpotService(
        @Autowired(required = false) UserLocationRepository locationRepository,
        @Autowired(required = false) UserProfileRepository profileRepository,
        @Autowired(required = false) UserRepository userRepository
    ) {
        this.locationRepository = locationRepository;
        this.profileRepository = profileRepository;
        this.userRepository = userRepository;
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4))
            .build();
        this.objectMapper = new ObjectMapper();
    }

    public SafeSpotsResponse suggestMidpointSafeSpots(UUID actorId, UUID peerId) {
        Instant now = Instant.now();
        double[] actorPoint = resolveApproxPoint(actorId, now);
        double[] peerPoint = peerId != null ? resolveApproxPoint(peerId, now) : actorPoint;

        double midLat = (actorPoint[0] + peerPoint[0]) / 2.0;
        double midLon = (actorPoint[1] + peerPoint[1]) / 2.0;
        // Coarsen midpoint slightly so exact endpoints cannot be algebraically reversed
        double safeMidLat = Math.round(midLat * 1000.0) / 1000.0;
        double safeMidLon = Math.round(midLon * 1000.0) / 1000.0;

        List<SafeSpotSuggestion> spots = queryOverpassPublicSpots(safeMidLat, safeMidLon);
        if (spots.isEmpty()) {
            spots = buildFallbackSafeSpots(safeMidLat, safeMidLon);
        }
        return new SafeSpotsResponse(safeMidLat, safeMidLon, spots);
    }

    private double[] resolveApproxPoint(UUID userId, Instant now) {
        if (locationRepository != null) {
            var active = locationRepository.findActiveLocation(userId, now);
            if (active.isPresent()) {
                return new double[] { active.get().latitude(), active.get().longitude() };
            }
        }
        String city = null;
        if (profileRepository != null) {
            city = profileRepository.findById(userId).map(p -> p.getCity()).orElse(null);
        }
        if ((city == null || city.isBlank()) && userRepository != null) {
            city = userRepository.findById(userId).map(u -> u.getCity()).orElse(null);
        }
        if (city != null && !city.isBlank()) {
            String key = city.trim().toLowerCase(Locale.ROOT);
            for (var entry : CITY_COORDS.entrySet()) {
                if (key.contains(entry.getKey())) {
                    return entry.getValue();
                }
            }
        }
        return new double[] { DEFAULT_LAT, DEFAULT_LON };
    }

    private List<SafeSpotSuggestion> queryOverpassPublicSpots(double lat, double lon) {
        try {
            String query = String.format(
                Locale.US,
                "[out:json][timeout:4];(node[\"amenity\"~\"^(cafe|library)$\"][\"name\"](around:2000,%.4f,%.4f);node[\"leisure\"=\"park\"][\"name\"](around:2000,%.4f,%.4f););out body 12;",
                lat, lon, lat, lon
            );
            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(OVERPASS_URL))
                .timeout(Duration.ofSeconds(5))
                .header("Content-Type", "text/plain; charset=UTF-8")
                .header("User-Agent", "DoodleSocialApp/1.0")
                .POST(HttpRequest.BodyPublishers.ofString(query, StandardCharsets.UTF_8))
                .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                return List.of();
            }
            JsonNode root = objectMapper.readTree(resp.body());
            JsonNode elements = root.path("elements");
            if (!elements.isArray()) {
                return List.of();
            }

            Map<String, SafeSpotSuggestion> deduped = new LinkedHashMap<>();
            for (JsonNode node : elements) {
                JsonNode tags = node.path("tags");
                String name = tags.path("name").asText("").trim();
                if (name.isEmpty()) continue;

                double spotLat = node.path("lat").asDouble(Double.NaN);
                double spotLon = node.path("lon").asDouble(Double.NaN);
                if (Double.isNaN(spotLat) || Double.isNaN(spotLon)) continue;

                String amenity = tags.path("amenity").asText("");
                String leisure = tags.path("leisure").asText("");
                String category = "park".equals(leisure)
                    ? "Public Park"
                    : "library".equals(amenity)
                        ? "Public Library"
                        : "Cafe";

                String street = tags.path("addr:street").asText("").trim();
                String suburb = tags.path("addr:suburb").asText("").trim();
                String address = !street.isEmpty()
                    ? street + (suburb.isEmpty() ? "" : ", " + suburb)
                    : (!suburb.isEmpty() ? suburb : "Public meetup spot near midpoint");

                double distMeters = haversineMeters(lat, lon, spotLat, spotLon);
                int coarsened = LocationPrivacyHelper.coarsenDistanceMeters(distMeters);
                String distanceLabel = coarsened <= 500
                    ? "Right near midpoint"
                    : String.format(Locale.US, "~%.1f km from midpoint", coarsened / 1000.0);

                deduped.putIfAbsent(
                    name.toLowerCase(Locale.ROOT),
                    new SafeSpotSuggestion(name, category, spotLat, spotLon, address, distanceLabel)
                );
                if (deduped.size() >= 6) break;
            }
            return new ArrayList<>(deduped.values());
        } catch (Exception ex) {
            log.debug("Overpass public spot lookup fallback activated: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<SafeSpotSuggestion> buildFallbackSafeSpots(double midLat, double midLon) {
        return List.of(
            new SafeSpotSuggestion(
                "Midpoint Coffee Spot",
                "Cafe",
                midLat + 0.0018,
                midLon + 0.0014,
                "Suggested busy public cafe area",
                "Right near midpoint"
            ),
            new SafeSpotSuggestion(
                "Central Community Park",
                "Public Park",
                midLat - 0.0015,
                midLon + 0.0019,
                "Open daylight-friendly public park zone",
                "Right near midpoint"
            ),
            new SafeSpotSuggestion(
                "Town Square / Bookstore Cafe",
                "Cafe",
                midLat + 0.0009,
                midLon - 0.0021,
                "Well-lit public square near halfway point",
                "Right near midpoint"
            )
        );
    }

    private static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double earth = 6371000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
            * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * earth * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
