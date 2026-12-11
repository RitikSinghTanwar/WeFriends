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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Open-source geospatial enrichment using OpenStreetMap (Overpass + Photon + Nominatim)
 * for local places, shops, buildings, and activity-matched recommendations, plus OSRM for live walking routes.
 */
@Service
public class OpenStreetMapService {

    private static final Logger log = LoggerFactory.getLogger(OpenStreetMapService.class);

    private static final List<String> OVERPASS_ENDPOINTS = List.of(
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter"
    );
    private static final String PHOTON_SEARCH_URL = "https://photon.komoot.io/api/";
    private static final String NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
    private static final String OSRM_FOOT_BASE = "https://router.project-osrm.org/route/v1/foot";

    private static final Duration PLACES_TTL = Duration.ofMinutes(20);
    private static final Duration SEARCH_TTL = Duration.ofMinutes(10);
    private static final Duration ROUTE_TTL = Duration.ofSeconds(12);
    private static final int MAX_CACHE_ENTRIES = 512;

    public record PlacePoiView(
        String id,
        String name,
        String category,
        String tagLabel,
        double latitude,
        double longitude,
        String subtitle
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

    private record CachedSearch(Instant cachedAt, List<PlacePoiView> results) {
    }

    private record CachedRoute(Instant cachedAt, WalkingRouteResponse route) {
    }

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final Map<String, CachedPlaces> placesCache = new ConcurrentHashMap<>();
    private final Map<String, CachedSearch> searchCache = new ConcurrentHashMap<>();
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
        int radiusMeters = Math.max(300, Math.min(3000, requestedRadiusMeters));
        int snappedRadius = radiusMeters <= 1000 ? 1000 : (radiusMeters <= 1800 ? 1800 : 3000);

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

    public List<PlacePoiView> suggestPlacesForActivity(String rawCategory, double latitude, double longitude) {
        double lat = clamp(latitude, -85.0, 85.0);
        double lng = clamp(longitude, -180.0, 180.0);
        String cat = rawCategory != null ? rawCategory.trim().toUpperCase(Locale.ROOT) : "HANGOUT";

        NearbyPlacesResponse nearby = findNearbyPlaces(lat, lng, 2200);
        List<PlacePoiView> pool = nearby.places();
        if (pool.isEmpty()) {
            return List.of();
        }

        Set<String> preferredCategories = switch (cat) {
            case "CHAI_COFFEE" -> Set.of("cafe", "food");
            case "SPORTS" -> Set.of("fitness", "park");
            case "COWORK" -> Set.of("cafe", "study");
            case "FOOD" -> Set.of("food", "cafe");
            case "WALK_RUN" -> Set.of("park", "fitness");
            case "MUSIC" -> Set.of("entertainment", "cafe", "park");
            case "GAMING" -> Set.of("entertainment", "shop", "cafe");
            case "STUDY" -> Set.of("study", "cafe");
            case "MOVIES" -> Set.of("entertainment", "shop");
            default -> Set.of("cafe", "park", "food", "shop", "entertainment", "place");
        };

        String customNeedle = cat.toLowerCase(Locale.ROOT);
        List<PlacePoiView> matched = pool.stream()
            .filter(p ->
                preferredCategories.contains(p.category())
                    || p.name().toLowerCase(Locale.ROOT).contains(customNeedle)
                    || p.tagLabel().toLowerCase(Locale.ROOT).contains(customNeedle)
            )
            .sorted(Comparator.comparingDouble(p -> haversineMeters(lat, lng, p.latitude(), p.longitude())))
            .limit(6)
            .toList();

        if (!matched.isEmpty()) {
            return matched;
        }
        return pool.stream()
            .filter(p -> !"transit".equals(p.category()) && !"finance".equals(p.category()))
            .sorted(Comparator.comparingDouble(p -> haversineMeters(lat, lng, p.latitude(), p.longitude())))
            .limit(6)
            .toList();
    }

    public List<PlacePoiView> searchPlaces(String rawQuery, Double nearLatitude, Double nearLongitude) {
        String trimmed = rawQuery != null ? rawQuery.trim() : "";
        if (trimmed.length() < 2) {
            return List.of();
        }
        String needle = trimmed.toLowerCase(Locale.ROOT);
        boolean hasBias = nearLatitude != null && nearLongitude != null;
        double biasLat = hasBias ? clamp(nearLatitude, -85.0, 85.0) : 20.5937;
        double biasLng = hasBias ? clamp(nearLongitude, -180.0, 180.0) : 78.9629;

        // 1. Collect instant matches from cached Overpass neighborhood POIs
        Map<String, PlacePoiView> merged = new LinkedHashMap<>();
        List<PlacePoiView> cachedMatches = new ArrayList<>();
        for (CachedPlaces bucket : placesCache.values()) {
            for (PlacePoiView poi : bucket.places()) {
                if (poi.name().toLowerCase(Locale.ROOT).contains(needle)
                    || poi.tagLabel().toLowerCase(Locale.ROOT).contains(needle)
                    || poi.subtitle().toLowerCase(Locale.ROOT).contains(needle)) {
                    cachedMatches.add(poi);
                }
            }
        }
        cachedMatches.stream()
            .sorted(Comparator.comparingDouble(p -> haversineMeters(biasLat, biasLng, p.latitude(), p.longitude())))
            .limit(6)
            .forEach(p -> merged.put(dedupKey(p), p));

        // 2. Query open-source OSM Photon + Overpass local name regex fallback + Nominatim fallback
        String searchCacheKey = String.format(
            Locale.ROOT,
            "%s|%.2f,%.2f",
            needle,
            hasBias ? Math.round(biasLat * 20.0) / 20.0 : 0.0,
            hasBias ? Math.round(biasLng * 20.0) / 20.0 : 0.0
        );
        Instant now = Instant.now();
        CachedSearch cached = searchCache.get(searchCacheKey);
        List<PlacePoiView> remoteResults;
        if (cached != null && Duration.between(cached.cachedAt(), now).compareTo(SEARCH_TTL) < 0) {
            remoteResults = cached.results();
        } else {
            List<PlacePoiView> photonResults = queryPhoton(trimmed, hasBias ? biasLat : null, hasBias ? biasLng : null);
            List<PlacePoiView> nomResults = photonResults.size() < 4
                ? queryNominatim(trimmed, hasBias ? biasLat : null, hasBias ? biasLng : null)
                : List.of();
            long nearbyCount = photonResults.stream()
                .filter(p -> haversineMeters(biasLat, biasLng, p.latitude(), p.longitude()) <= 25_000.0)
                .count();
            List<PlacePoiView> overpassNameResults = nearbyCount < 3
                ? queryOverpassByName(trimmed, biasLat, biasLng)
                : List.of();
            Map<String, PlacePoiView> combinedRemote = new LinkedHashMap<>();
            for (PlacePoiView p : overpassNameResults) combinedRemote.putIfAbsent(dedupKey(p), p);
            for (PlacePoiView p : photonResults) combinedRemote.putIfAbsent(dedupKey(p), p);
            for (PlacePoiView p : nomResults) combinedRemote.putIfAbsent(dedupKey(p), p);
            remoteResults = new ArrayList<>(combinedRemote.values());
            if (!remoteResults.isEmpty()) {
                pruneIfOversized(searchCache);
                searchCache.put(searchCacheKey, new CachedSearch(now, remoteResults));
            }
        }

        for (PlacePoiView remote : remoteResults) {
            merged.putIfAbsent(dedupKey(remote), remote);
        }

        // Always rank nearby places first (closest distance from map/user center)
        return merged.values().stream()
            .sorted(Comparator.comparingDouble(p -> haversineMeters(biasLat, biasLng, p.latitude(), p.longitude())))
            .limit(8)
            .toList();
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
            [out:json][timeout:11];
            (
              nwr(around:%d,%f,%f)["name"]["leisure"];
              nwr(around:%d,%f,%f)["name"]["amenity"];
              nwr(around:%d,%f,%f)["name"]["shop"];
              nwr(around:%d,%f,%f)["name"]["office"];
              nwr(around:%d,%f,%f)["name"]["craft"];
              nwr(around:%d,%f,%f)["name"]["healthcare"];
              nwr(around:%d,%f,%f)["name"]["tourism"];
              nwr(around:%d,%f,%f)["name"]["railway"~"^(station|subway_entrance)$"];
              node(around:%d,%f,%f)["name"]["highway"="bus_stop"];
              nwr(around:%d,%f,%f)["name"]["place"~"^(neighbourhood|suburb|quarter|square)$"];
              nwr(around:%d,%f,%f)["name"]["building"]["amenity"!~"."]["shop"!~"."]["leisure"!~"."]["office"!~"."];
            );
            out center 480;
            """,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
            radiusMeters, lat, lng,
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
                    .timeout(Duration.ofSeconds(12))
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

    private List<PlacePoiView> queryOverpassByName(String rawQuery, double lat, double lng) {
        String safePattern = rawQuery.replaceAll("[\\\\^$.|?*+()\\[\\]{}\"]", "").trim();
        if (safePattern.length() < 2) {
            return List.of();
        }
        String ql = String.format(
            Locale.ROOT,
            """
            [out:json][timeout:6];
            nwr(around:20000,%f,%f)["name"~"%s",i];
            out center 16;
            """,
            lat, lng, safePattern
        );
        String formBody = "data=" + URLEncoder.encode(ql, StandardCharsets.UTF_8);
        try {
            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(OVERPASS_ENDPOINTS.get(0)))
                .timeout(Duration.ofSeconds(6))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Accept", "application/json")
                .header("User-Agent", "DoodleFriendsApp/1.0 (+https://github.com/RitikSinghTanwar/WeFriends)")
                .POST(HttpRequest.BodyPublishers.ofString(formBody))
                .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                return parseOverpassResponse(response.body(), lat, lng);
            }
        } catch (Exception ex) {
            log.debug("[OSM] Overpass name search error: {}", ex.getMessage());
        }
        return List.of();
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

        Map<String, PlacePoiView> unique = new LinkedHashMap<>();
        for (JsonNode el : elements) {
            JsonNode tags = el.path("tags");
            String englishName = tags.path("name:en").asString("").trim();
            String intName = tags.path("int_name").asString("").trim();
            String defaultName = tags.path("name").asString("").trim();
            String name = !englishName.isEmpty()
                ? englishName
                : (!defaultName.isEmpty() ? defaultName : intName);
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
            String street = tags.path("addr:street").asString("").trim();
            String suburb = tags.path("addr:suburb").asString("").trim();
            String subtitle = !street.isEmpty() ? street : (!suburb.isEmpty() ? suburb : info.tagLabel());
            PlacePoiView poi = new PlacePoiView(id, name, info.category(), info.tagLabel(), poiLat, poiLng, subtitle);
            unique.putIfAbsent(dedupKey(poi), poi);
        }

        return unique.values().stream()
            .sorted(Comparator.comparingDouble(p -> haversineMeters(centerLat, centerLng, p.latitude(), p.longitude())))
            .limit(400)
            .toList();
    }

    private List<PlacePoiView> queryPhoton(String query, Double biasLat, Double biasLng) {
        String encodedQ = URLEncoder.encode(query, StandardCharsets.UTF_8);
        StringBuilder url = new StringBuilder(PHOTON_SEARCH_URL)
            .append("?q=").append(encodedQ)
            .append("&lang=en&limit=8");
        if (biasLat != null && biasLng != null) {
            url.append(String.format(Locale.ROOT, "&lat=%f&lon=%f&location_bias_scale=0.1", biasLat, biasLng));
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url.toString()))
                .timeout(Duration.ofSeconds(4))
                .header("Accept", "application/json")
                .header("User-Agent", "DoodleFriendsApp/1.0 (+https://github.com/RitikSinghTanwar/WeFriends)")
                .GET()
                .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.debug("[OSM] Photon returned HTTP {}", response.statusCode());
                return List.of();
            }
            return parsePhotonResponse(response.body());
        } catch (Exception ex) {
            log.debug("[OSM] Photon search error: {}", ex.getMessage());
            return List.of();
        }
    }

    List<PlacePoiView> parsePhotonResponse(String body) {
        if (body == null || body.isBlank()) {
            return List.of();
        }
        JsonNode root = objectMapper.readTree(body);
        JsonNode features = root.path("features");
        if (!features.isArray()) {
            return List.of();
        }

        List<PlacePoiView> out = new ArrayList<>();
        for (JsonNode feat : features) {
            JsonNode coords = feat.path("geometry").path("coordinates");
            if (!coords.isArray() || coords.size() < 2) {
                continue;
            }
            double lon = coords.get(0).asDouble(Double.NaN);
            double lat = coords.get(1).asDouble(Double.NaN);
            if (Double.isNaN(lat) || Double.isNaN(lon)) {
                continue;
            }
            JsonNode props = feat.path("properties");
            String name = props.path("name").asString("").trim();
            if (name.isEmpty()) {
                continue;
            }
            String osmKey = props.path("osm_key").asString("");
            String osmVal = props.path("osm_value").asString("");
            CategoryInfo info = classifyNominatim(osmKey, osmVal);
            String street = props.path("street").asString("").trim();
            String district = props.path("district").asString(props.path("locality").asString("")).trim();
            String city = props.path("city").asString("").trim();
            String subtitle = List.of(street, district, city).stream()
                .filter(s -> !s.isEmpty() && !s.equalsIgnoreCase(name))
                .distinct()
                .limit(2)
                .reduce((a, b) -> a + ", " + b)
                .orElse(info.tagLabel());
            String id = "pho:" + props.path("osm_id").asString(name);
            out.add(new PlacePoiView(id, name, info.category(), info.tagLabel(), lat, lon, subtitle));
        }
        return out;
    }

    private List<PlacePoiView> queryNominatim(String query, Double biasLat, Double biasLng) {
        String encodedQ = URLEncoder.encode(query, StandardCharsets.UTF_8);
        StringBuilder url = new StringBuilder(NOMINATIM_SEARCH_URL)
            .append("?q=").append(encodedQ)
            .append("&format=jsonv2&addressdetails=1&namedetails=1&accept-language=en&limit=8");
        if (biasLat != null && biasLng != null) {
            double delta = 0.25;
            url.append(String.format(
                Locale.ROOT,
                "&viewbox=%f,%f,%f,%f",
                biasLng - delta,
                biasLat + delta,
                biasLng + delta,
                biasLat - delta
            ));
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url.toString()))
                .timeout(Duration.ofSeconds(4))
                .header("Accept", "application/json")
                .header("Accept-Language", "en")
                .header("User-Agent", "DoodleFriendsApp/1.0 (+https://github.com/RitikSinghTanwar/WeFriends)")
                .GET()
                .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.debug("[OSM] Nominatim returned HTTP {}", response.statusCode());
                return List.of();
            }
            return parseNominatimResponse(response.body());
        } catch (Exception ex) {
            log.debug("[OSM] Nominatim search error: {}", ex.getMessage());
            return List.of();
        }
    }

    List<PlacePoiView> parseNominatimResponse(String body) {
        if (body == null || body.isBlank()) {
            return List.of();
        }
        JsonNode arr = objectMapper.readTree(body);
        if (!arr.isArray()) {
            return List.of();
        }

        List<PlacePoiView> out = new ArrayList<>();
        for (JsonNode item : arr) {
            double lat = item.path("lat").asDouble(Double.NaN);
            double lon = item.path("lon").asDouble(Double.NaN);
            if (Double.isNaN(lat) || Double.isNaN(lon)) {
                continue;
            }
            String displayName = item.path("display_name").asString("").trim();
            String englishName = item.path("namedetails").path("name:en").asString("").trim();
            String explicitName = item.path("name").asString("").trim();
            String firstPart = displayName.contains(",")
                ? displayName.substring(0, displayName.indexOf(',')).trim()
                : displayName;
            String name = !englishName.isEmpty()
                ? englishName
                : (!explicitName.isEmpty() ? explicitName : firstPart);
            if (name.isEmpty()) {
                continue;
            }

            String osmClass = item.path("class").asString("");
            String osmType = item.path("type").asString("");
            CategoryInfo info = classifyNominatim(osmClass, osmType);
            JsonNode addr = item.path("address");
            String suburb = addr.path("suburb").asString("").trim();
            String city = addr.path("city").asString(addr.path("town").asString(addr.path("state_district").asString(""))).trim();
            String subtitle = List.of(suburb, city).stream()
                .filter(s -> !s.isEmpty() && !s.equalsIgnoreCase(name))
                .reduce((a, b) -> a + ", " + b)
                .orElse(displayName.length() > name.length() ? displayName : info.tagLabel());

            String id = "nom:" + item.path("place_id").asString(name);
            out.add(new PlacePoiView(id, name, info.category(), info.tagLabel(), lat, lon, subtitle));
        }
        return out;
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

    private static CategoryInfo classifyNominatim(String osmClass, String osmType) {
        return switch (osmClass) {
            case "leisure" -> new CategoryInfo("park", "Park & Leisure");
            case "railway", "aeroway" -> new CategoryInfo("transit", "Transit");
            case "highway" -> "bus_stop".equals(osmType) ? new CategoryInfo("transit", "Bus Stop") : new CategoryInfo("place", "Road");
            case "shop" -> new CategoryInfo("shop", "Shop");
            case "office", "building" -> new CategoryInfo("building", "Building");
            case "healthcare" -> new CategoryInfo("medical", "Medical");
            case "tourism" -> new CategoryInfo("place", "Landmark");
            case "amenity" -> switch (osmType) {
                case "cafe", "bakery", "ice_cream" -> new CategoryInfo("cafe", "Cafe");
                case "restaurant", "fast_food", "bar", "pub" -> new CategoryInfo("food", "Food");
                case "pharmacy", "hospital", "clinic", "doctors" -> new CategoryInfo("medical", "Medical");
                case "bank", "atm" -> new CategoryInfo("finance", "Bank / ATM");
                case "cinema" -> new CategoryInfo("entertainment", "Cinema");
                case "library", "school", "college", "university" -> new CategoryInfo("study", "Campus / Study");
                default -> new CategoryInfo("place", "Place");
            };
            default -> new CategoryInfo("place", "Place");
        };
    }

    private static CategoryInfo classifyPoi(JsonNode tags) {
        String leisure = tags.path("leisure").asString("");
        if (!leisure.isEmpty()) {
            return switch (leisure) {
                case "park", "garden", "playground" -> new CategoryInfo("park", "Park");
                case "sports_centre", "fitness_centre", "stadium" -> new CategoryInfo("fitness", "Sports & Fitness");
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

        if (!tags.path("healthcare").asString("").isEmpty()) {
            return new CategoryInfo("medical", "Medical");
        }

        String amenity = tags.path("amenity").asString("");
        if (!amenity.isEmpty()) {
            return switch (amenity) {
                case "cafe", "bakery", "ice_cream" -> new CategoryInfo("cafe", "Cafe");
                case "restaurant", "fast_food", "bar", "pub" -> new CategoryInfo("food", "Food");
                case "pharmacy", "hospital", "clinic", "doctors" -> new CategoryInfo("medical", "Medical");
                case "bank", "atm" -> new CategoryInfo("finance", "Bank / ATM");
                case "fuel" -> new CategoryInfo("transit", "Fuel");
                case "place_of_worship" -> new CategoryInfo("place", "Landmark");
                case "cinema" -> new CategoryInfo("entertainment", "Cinema");
                case "library", "school", "college", "university" -> new CategoryInfo("study", "Campus / Library");
                default -> new CategoryInfo("place", "Place");
            };
        }

        String shop = tags.path("shop").asString("");
        if (!shop.isEmpty()) {
            if ("mall".equals(shop) || "department_store".equals(shop) || "supermarket".equals(shop)) {
                return new CategoryInfo("shop", "Mall / Market");
            }
            if ("coffee".equals(shop) || "bakery".equals(shop)) {
                return new CategoryInfo("cafe", "Cafe & Bakery");
            }
            if ("books".equals(shop)) {
                return new CategoryInfo("shop", "Bookshop");
            }
            return new CategoryInfo("shop", "Shop");
        }

        if (!tags.path("office").asString("").isEmpty()) {
            return new CategoryInfo("building", "Office / Hub");
        }

        String tourism = tags.path("tourism").asString("");
        if (!tourism.isEmpty()) {
            return switch (tourism) {
                case "hotel" -> new CategoryInfo("building", "Hotel");
                default -> new CategoryInfo("place", "Landmark");
            };
        }

        if (!tags.path("building").asString("").isEmpty()) {
            return new CategoryInfo("building", "Building");
        }

        return new CategoryInfo("place", "Place");
    }

    private static String dedupKey(PlacePoiView p) {
        return String.format(
            Locale.ROOT,
            "%s|%.4f|%.4f",
            p.name().toLowerCase(Locale.ROOT),
            p.latitude(),
            p.longitude()
        );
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
