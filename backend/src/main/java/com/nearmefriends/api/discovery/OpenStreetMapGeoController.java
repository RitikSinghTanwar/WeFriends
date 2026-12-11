package com.nearmefriends.api.discovery;

import com.nearmefriends.api.discovery.OpenStreetMapService.NearbyPlacesResponse;
import com.nearmefriends.api.discovery.OpenStreetMapService.PlacePoiView;
import com.nearmefriends.api.discovery.OpenStreetMapService.WalkingRouteResponse;
import com.nearmefriends.api.security.AuthenticatedUser;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/geo")
public class OpenStreetMapGeoController {

    private final OpenStreetMapService osmService;

    public OpenStreetMapGeoController(OpenStreetMapService osmService) {
        this.osmService = osmService;
    }

    @GetMapping("/places")
    public NearbyPlacesResponse getNearbyPlaces(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam double lat,
        @RequestParam double lng,
        @RequestParam(defaultValue = "1200") int radiusMeters
    ) {
        return osmService.findNearbyPlaces(lat, lng, radiusMeters);
    }

    @GetMapping("/search")
    public List<PlacePoiView> searchPlaces(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam("q") String query,
        @RequestParam(required = false) Double lat,
        @RequestParam(required = false) Double lng
    ) {
        return osmService.searchPlaces(query, lat, lng);
    }

    @GetMapping("/suggestions")
    public List<PlacePoiView> suggestPlaces(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(defaultValue = "HANGOUT") String category,
        @RequestParam double lat,
        @RequestParam double lng
    ) {
        return osmService.suggestPlacesForActivity(category, lat, lng);
    }

    @GetMapping("/walking-route")
    public WalkingRouteResponse getWalkingRoute(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam double fromLat,
        @RequestParam double fromLng,
        @RequestParam double toLat,
        @RequestParam double toLng
    ) {
        return osmService.findWalkingRoute(fromLat, fromLng, toLat, toLng);
    }
}
