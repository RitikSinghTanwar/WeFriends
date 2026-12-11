package com.nearmefriends.api.discovery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class OpenStreetMapServiceTest {

    private final OpenStreetMapService service = new OpenStreetMapService();

    @Test
    void parsesAndCategorizesOverpassPlaces() {
        String sampleJson = """
            {
              "elements": [
                {
                  "type": "node",
                  "id": 101,
                  "lat": 12.9716,
                  "lon": 77.5946,
                  "tags": { "name": "Cubbon Park", "leisure": "park" }
                },
                {
                  "type": "way",
                  "id": 202,
                  "center": { "lat": 12.9722, "lon": 77.5955 },
                  "tags": { "name": "Third Wave Coffee", "amenity": "cafe" }
                },
                {
                  "type": "node",
                  "id": 303,
                  "lat": 12.9730,
                  "lon": 77.5960,
                  "tags": { "name": "MG Road Metro", "railway": "subway_entrance" }
                },
                {
                  "type": "node",
                  "id": 404,
                  "lat": 12.9740,
                  "lon": 77.5970,
                  "tags": { "amenity": "cafe" }
                },
                {
                  "type": "way",
                  "id": 505,
                  "center": { "lat": 12.9745, "lon": 77.5975 },
                  "tags": { "name": "Prestigia Tech Tower", "building": "commercial" }
                }
              ]
            }
            """;

        var places = service.parseOverpassResponse(sampleJson, 12.9716, 77.5946);
        assertEquals(4, places.size());
        assertEquals("Cubbon Park", places.get(0).name());
        assertEquals("park", places.get(0).category());
        assertEquals("Third Wave Coffee", places.get(1).name());
        assertEquals("cafe", places.get(1).category());
        assertEquals("MG Road Metro", places.get(2).name());
        assertEquals("transit", places.get(2).category());
        assertEquals("Prestigia Tech Tower", places.get(3).name());
        assertEquals("building", places.get(3).category());
    }

    @Test
    void parsesNominatimSearchResults() {
        String nominatimJson = """
            [
              {
                "place_id": 9911,
                "lat": "12.9756",
                "lon": "77.6066",
                "class": "shop",
                "type": "mall",
                "name": "Garuda Mall",
                "display_name": "Garuda Mall, Magrath Road, Bengaluru, Karnataka",
                "address": { "suburb": "Ashok Nagar", "city": "Bengaluru" }
              }
            ]
            """;

        var results = service.parseNominatimResponse(nominatimJson);
        assertEquals(1, results.size());
        assertEquals("Garuda Mall", results.get(0).name());
        assertEquals("shop", results.get(0).category());
        assertEquals("Ashok Nagar, Bengaluru", results.get(0).subtitle());

        String photonJson = """
            {
              "features": [
                {
                  "geometry": { "coordinates": [77.6412, 12.9784] },
                  "properties": {
                    "osm_id": 4455,
                    "osm_key": "amenity",
                    "osm_value": "cafe",
                    "name": "Third Wave Coffee Roasters",
                    "street": "100 Feet Road",
                    "district": "Indiranagar",
                    "city": "Bengaluru"
                  }
                }
              ]
            }
            """;
        var photonResults = service.parsePhotonResponse(photonJson);
        assertEquals(1, photonResults.size());
        assertEquals("Third Wave Coffee Roasters", photonResults.get(0).name());
        assertEquals("cafe", photonResults.get(0).category());
    }

    @Test
    void parsesOsrmFootRouteAndFallsBackCleanly() {
        String osrmJson = """
            {
              "code": "Ok",
              "routes": [
                {
                  "distance": 524.5,
                  "duration": 388.2,
                  "geometry": {
                    "type": "LineString",
                    "coordinates": [
                      [77.5946, 12.9716],
                      [77.5958, 12.9724],
                      [77.5971, 12.9732]
                    ]
                  }
                }
              ]
            }
            """;

        var route = service.parseOsrmResponse(osrmJson);
        assertTrue(route.routed());
        assertEquals(524.5, route.distanceMeters());
        assertEquals(3, route.coordinates().size());

        var fallback = OpenStreetMapService.fallbackRoute(12.9716, 77.5946, 12.9760, 77.5980, 610.0);
        assertFalse(fallback.routed());
        assertEquals(2, fallback.coordinates().size());
        assertTrue(fallback.durationSeconds() > 0);
    }
}
