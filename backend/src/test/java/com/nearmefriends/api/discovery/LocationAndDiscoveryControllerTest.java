package com.nearmefriends.api.discovery;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nearmefriends.api.config.SecurityConfig;
import com.nearmefriends.api.discovery.DiscoveryDtos.NearbySearchResponse;
import com.nearmefriends.api.location.LocationController;
import com.nearmefriends.api.location.LocationDtos.LocationUpdateResponse;
import com.nearmefriends.api.location.LocationService;
import com.nearmefriends.api.security.CookieService;
import com.nearmefriends.api.security.JwtAuthenticationFilter;
import com.nearmefriends.api.security.JwtService;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest({LocationController.class, DiscoveryController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
class LocationAndDiscoveryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private LocationService locationService;

    @MockitoBean
    private DiscoveryService discoveryService;

    @Test
    void endpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/discovery/nearby"))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/location/preferences"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void updatesLocationAndQueriesDiscoveryWhenAuthenticated() throws Exception {
        UUID userId = UUID.randomUUID();
        String jwt = jwtService.generateAccessToken(userId, "aarav@example.com", List.of("ROLE_USER"));

        when(locationService.updateMyLocation(eq(userId), any()))
            .thenReturn(new LocationUpdateResponse(true, Instant.now(), Instant.now().plusSeconds(3600)));
        when(discoveryService.searchNearbyCards(eq(userId), any()))
            .thenReturn(new NearbySearchResponse(List.of(), 0, 20, 0));

        mockMvc.perform(
                put("/api/v1/location/me")
                    .with(csrf())
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"latitude\":12.9716,\"longitude\":77.5946,\"accuracyMeters\":20}")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(true));

        mockMvc.perform(
                get("/api/v1/discovery/nearby?radiusKm=10")
                    .cookie(new Cookie(CookieService.ACCESS_COOKIE, jwt))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalReturned").value(0));
    }
}

