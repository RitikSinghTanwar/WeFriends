package com.nearmefriends.api.common;

import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("dev-no-db")
@RequestMapping("/api/v1")
public class DevNoDbFallbackController {

    @GetMapping("/auth/csrf")
    public ResponseEntity<Map<String, String>> csrfPreview() {
        return ResponseEntity.ok(Map.of("mode", "dev-no-db"));
    }

    @RequestMapping({
        "/auth/register",
        "/auth/login",
        "/auth/verify-email",
        "/auth/forgot-password",
        "/auth/reset-password",
        "/auth/refresh",
        "/auth/logout",
        "/auth/me",
        "/auth/deactivate",
        "/auth/account",
        "/users/**",
        "/interests",
        "/location/**",
        "/discovery/**",
        "/friends/**",
        "/friend-requests/**",
        "/posts/**",
        "/conversations/**",
        "/notifications/**",
        "/blocks/**",
        "/reports/**",
        "/admin/**"
    })
    public ResponseEntity<ProblemDetail> databaseRequired() {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(
            HttpStatus.SERVICE_UNAVAILABLE,
            "PostgreSQL + PostGIS database is not connected (backend is running in dev-no-db preview mode)."
        );
        detail.setTitle("Database Not Connected");
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(detail);
    }
}
