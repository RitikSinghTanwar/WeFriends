package com.nearmefriends.api.discovery;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Open-source geospatial enrichment using OpenStreetMap (Overpass API) for local places
 * (parks, shops, cafes, restaurants, transit) and OSRM for live pedestrian walking routes.
 */
@Service
public class OpenStreetMapService {

    private static final Logger log = LoggerFactory.getLogger(OpenStreetMapService.class);

    private static final List<String> OVERPASS_ENDPOINTS = List.of(
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter"
    );
    private static final String OSRM_FOOT_BASE = "https://router.project-osrm.org/route/v1/foot";

    private static final Duration PLACES_TTL = Duration.ofMinutes(15);
    private static final Duration ROUTE_TTL = Duration.ofSeconds(12);
    private static final int MAX_CACHE_ENTRIES = 256;

    public record PlacePoiView(
        String id,
        String name,
        String category,
        String tagLabel,
        double latitude,
        double longitude
    ) {
    }

    public record NearbyPlacesResponse(
        double centerLatitude,
        double centerLongitude,
        int radiusMeters,
        List<PlacePoiView> places
    ) {
    }

    public record WalkingRouteResponse(
        double distanceMeters,
        double durationSeconds,
        boolean routed,
        List<double[]> coordinates
    ) {
    }

    private record CachedPlaces(Instant cachedAt, List<PlacePoiView> places) {
    }

    private record CachedRoute(Instant cachedAt, WalkingRouteResponse route) {
    }

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final Map<String, CachedPlaces> placesCache = new ConcurrentHashMap<>();
    private final Map<String, CachedRoute> routeCache = new ConcurrentHashMap<>();

    public OpenStreetMapService() {
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4))
            .build();
        this.objectMapper = new ObjectMapper();
    }

    public NearbyPlacesResponse findNearbyPlaces(double latitude, double longitude, int requestedRadiusMeters) {
        double lat = clamp(latitude, -85.0, 85.0);
        double lng = clamp(longitude, -180.0, 180.0);
        int radiusMeters = Math.max(300, Math.min(2500, requestedRadiusMeters));
        int snappedRadius = radiusMeters <= 800 ? 800 : (radiusMeters <= 1500 ? 1500 : 2500);

        String cacheKey = String.format(
            Locale.ROOT,
            "%.3f:%.3f:%d",
            Math.round(lat * 200.0) / 200.0,
            Math.round(lng * 200.0) / 200.0,
            snappedRadius
        );

        Instant now = Instant.now();
        CachedPlaces cached = placesCache.get(cacheKey);
        if (cached != null && Duration.between(cached.cachedAt(), now).compareTo(PLACES_TTL) < 0) {
            return new NearbyPlacesResponse(lat, lng, snappedRadius, cached.places());
        }

        List<PlacePoiView> fetched = queryOverpass(lat, lng, snappedRadius);
        if (fetched != null) {
            pruneIfOversized(placesCache);
            placesCache.put(cacheKey, new CachedPlaces(now, fetched));
            return new NearbyPlacesResponse(lat, lng, snappedRadius, fetched);
        }

        List<PlacePoiView> fallback = cached != null ? cached.places() : List.of();
        return new NearbyPlacesResponse(lat, lng, snappedRadius, fallback);
    }

    public WalkingRouteResponse findWalkingRoute(
        double fromLatitude,
        double fromLongitude,
        double toLatitude,
        double toLongitude
    ) {
        double fromLat = clamp(fromLatitude, -85.0, 85.0);
        double fromLng = clamp(fromLongitude, -180.0, 180.0);
        double toLat = clamp(toLatitude, -85.0, 85.0);
        double toLng = clamp(toLongitude, -180.0, 180.0);

        double directMeters = haversineMeters(fromLat, fromLng, toLat, toLng);
        if (directMeters < 8.0) {
            return new WalkingRouteResponse(
                directMeters,
                0.0,
                false,
                List.of(new double[]{fromLng, fromLat}, new double[]{toLng, toLat})
            );
        }

        // For long distances (> 40km), avoid excessive pedestrian graph routing and show geodesic path
        if (directMeters > 40_000.0) {
            return fallbackRoute(fromLat, fromLng, toLat, toLng, directMeters);
        }

        String cacheKey = String.format(
            Locale.ROOT,
            "%.4f,%.4f->%.4f,%.4f",
            Math.round(fromLat * 5000.0) / 5000.0,
            Math.round(fromLng * 5000.0) / 5000.0,
            Math.round(toLat * 5000.0) / 5000.0,
            Math.round(toLng * 5000.0) / 5000.0
        );

        Instant now = Instant.now();
        CachedRoute cached = routeCache.get(cacheKey);
        if (cached != null && Duration.between(cached.cachedAt(), now).compareTo(ROUTE_TTL) < 0) {
            return cached.route();
        }

        WalkingRouteResponse routed = queryOsrmFootRoute(fromLat, fromLng, toLat, toLng);
        if (routed != null) {
            pruneIfOversized(routeCache);
            routeCache.put(cacheKey, new CachedRoute(now, routed));
            return routed;
        }

        return cached != null
            ? cached.route()
            : fallbackRoute(fromLat, fromLng, toLat, toLng, directMeters);
    }

    private List<PlacePoiView> queryOverpass(double lat, double lng, int radiusMeters) {
        String ql = String.format(
            Locale.ROOT,
            """
            [out:json][timeout:8];
            (
              nwr(around:%d,%f,%f)["name"]["leisure"~"^(park|garden|playground|sports_centre|fitness_centre)$"];
              nwr(around:%d,%f,%f)["name"]["amenity"~"^(cafe|restaurant|fast_food|bakery|library|cinema|college|university|ice_cream)$"];
              nwr(around:%d,%f,%f)["name"]["shop"~"^(supermarket|mall|bakery|books|coffee|convenience|clothes|department_store)$"];
              nwr(around:%d,%f,%f)["name"]["railway"~"^(station|subway_entrance)$"];
              node(around:%d,%f,%f)["name"]["highway"="bus_stop"];
            );
            out center 90;
            """,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng
        );

        String formBody = "data=" + URLEncoder.encode(ql, StandardCharsets.UTF_8);

        for (String endpoint : OVERPASS_ENDPOINTS) {
            try {
                HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(9))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .header("Accept", "application/json")
                    .header("User-Agent", "DoodleFriendsApp/1.0 (+https://github.com/RitikSinghTanwar/WeFriends)")
                    .POST(HttpRequest.BodyPublishers.ofString(formBody))
                    .build();
                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() >= 200 && response.statusCode() < 300) {
                    return parseOverpassResponse(response.body(), lat, lng);
                }
                log.debug("[OSM] Overpass {} returned HTTP {}", endpoint, response.statusCode());
            } catch (Exception ex) {
                log.debug("[OSM] Overpass {} error: {}", endpoint, ex.getMessage());
            }
        }
        return null;
    }

    List<PlacePoiView> parseOverpassResponse(String body, double centerLat, double centerLng) {
        if (body == null || body.isBlank()) {
            return List.of();
        }
        JsonNode root = objectMapper.readTree(body);
        JsonNode elements = root.path("elements");
        if (!elements.isArray()) {
            return List.of();
        }

        List<PlacePoiView> parsed = new ArrayList<>();
        for (JsonNode el : elements) {
            JsonNode tags = el.path("tags");
            String name = tags.path("name").asString("").trim();
            if (name.isEmpty() || name.length() > 80) {
                continue;
            }
            double poiLat = el.hasNonNull("lat")
                ? el.get("lat").asDouble()
                : el.path("center").path("lat").asDouble(Double.NaN);
            double poiLng = el.hasNonNull("lon")
                ? el.get("lon").asDouble()
                : el.path("center").path("lon").asDouble(Double.NaN);
            if (Double.isNaN(poiLat) || Double.isNaN(poiLng)) {
                continue;
            }

            CategoryInfo info = classifyPoi(tags);
            String id = el.path("type").asString("node") + ":" + el.path("id").asString("");
            parsed.add(new PlacePoiView(id, name, info.category(), info.tagLabel(), poiLat, poiLng));
        }

        // Prioritize closer landmarks up to 75 items to keep the map uncluttered
        return parsed.stream()
            .sorted(Comparator.comparingDouble(p -> haversineMeters(centerLat, centerLng, p.latitude(), p.longitude())))
            .limit(75)
            .toList();
    }

    private WalkingRouteResponse queryOsrmFootRoute(
        double fromLat,
        double fromLng,
        double toLat,
        double toLng
    ) {
        String url = String.format(
            Locale.ROOT,
            "%s/%f,%f;%f,%f?overview=full&geometries=geojson&steps=false",
            OSRM_FOOT_BASE,
            fromLng, fromLat,
            toLng, toLat
        );
        try {
            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(5))
                .header("Accept", "application/json")
                .header("User-Agent", "DoodleFriendsApp/1.0 (+https://github.com/RitikSinghTanwar/WeFriends)")
                .GET()
                .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.debug("[OSRM] Route API returned HTTP {}", response.statusCode());
                return null;
            }
            return parseOsrmResponse(response.body());
        } catch (Exception ex) {
            log.debug("[OSRM] Route error: {}", ex.getMessage());
            return null;
        }
    }

    WalkingRouteResponse parseOsrmResponse(String body) {
        if (body == null || body.isBlank()) {
            return null;
        }
        JsonNode root = objectMapper.readTree(body);
        if (!"Ok".equalsIgnoreCase(root.path("code").asString(""))) {
            return null;
        }
        JsonNode routes = root.path("routes");
        if (!routes.isArray() || routes.isEmpty()) {
            return null;
        }
        JsonNode best = routes.get(0);
        double distance = best.path("distance").asDouble(0.0);
        double duration = best.path("duration").asDouble(0.0);
        JsonNode coordsNode = best.path("geometry").path("coordinates");
        if (!coordsNode.isArray() || coordsNode.size() < 2) {
            return null;
        }
        List<double[]> coords = new ArrayList<>(coordsNode.size());
        for (JsonNode pair : coordsNode) {
            if (pair.isArray() && pair.size() >= 2) {
                coords.add(new double[]{pair.get(0).asDouble(), pair.get(1).asDouble()});
            }
        }
        if (coords.size() < 2) {
            return null;
        }
        return new WalkingRouteResponse(distance, duration, true, coords);
    }

    static WalkingRouteResponse fallbackRoute(
        double fromLat,
        double fromLng,
        double toLat,
        double toLng,
        double directMeters
    ) {
        // Average walking pace ~1.35 m/s (~4.85 km/h)
        double estimatedSeconds = directMeters / 1.35;
        return new WalkingRouteResponse(
            directMeters,
            estimatedSeconds,
            false,
            List.of(new double[]{fromLng, fromLat}, new double[]{toLng, toLat})
        );
    }

    static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double earthRadiusMeters = 6_371_000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
            * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return earthRadiusMeters * c;
    }

    private record CategoryInfo(String category, String tagLabel) {
    }

    private static CategoryInfo classifyPoi(JsonNode tags) {
        String leisure = tags.path("leisure").asString("");
        if (!leisure.isEmpty()) {
            return switch (leisure) {
                case "park", "garden", "playground" -> new CategoryInfo("park", "Park");
                case "sports_centre", "fitness_centre" -> new CategoryInfo("fitness", "Sports & Fitness");
                default -> new CategoryInfo("park", "Leisure");
            };
        }

        String railway = tags.path("railway").asString("");
        String highway = tags.path("highway").asString("");
        if (!railway.isEmpty() || "bus_stop".equals(highway)) {
            return "subway_entrance".equals(railway)
                ? new CategoryInfo("transit", "Metro")
                : new CategoryInfo("transit", "Transit");
        }

        String amenity = tags.path("amenity").asString("");
        if (!amenity.isEmpty()) {
            return switch (amenity) {
                case "cafe", "bakery", "ice_cream" -> new CategoryInfo("cafe", "Cafe");
                case "restaurant", "fast_food" -> new CategoryInfo("food", "Food");
                case "cinema" -> new CategoryInfo("entertainment", "Cinema");
                case "library", "college", "university" -> new CategoryInfo("study", "Campus / Library");
                default -> new CategoryInfo("food", "Place");
            };
        }

        String shop = tags.path("shop").asString("");
        if ("mall".equals(shop) || "department_store".equals(shop)) {
            return new CategoryInfo("shop", "Mall");
        }
        if ("coffee".equals(shop) || "bakery".equals(shop)) {
            return new CategoryInfo("cafe", "Cafe & Bakery");
        }
        if ("books".equals(shop)) {
            return new CategoryInfo("shop", "Bookshop");
        }
        return new CategoryInfo("shop", "Shop");
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    private static <T> void pruneIfOversized(Map<String, T> cache) {
        if (cache.size() >= MAX_CACHE_ENTRIES) {
            cache.clear();
        }
    }
}
