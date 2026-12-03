package com.nearmefriends.api.common;

import java.time.Instant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    public record HealthResponse(String status, String service, Instant timestamp) {
    }

    @GetMapping
    public HealthResponse health() {
        return new HealthResponse("UP", "near-me-friends-api", Instant.now());
    }
}

