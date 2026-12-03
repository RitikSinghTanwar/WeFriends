package com.nearmefriends.api.security;

import com.nearmefriends.api.config.AuthProperties;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

@Service
public class CookieService {

    public static final String ACCESS_COOKIE = "nmf_access";
    public static final String REFRESH_COOKIE = "nmf_refresh";

    private final AuthProperties authProperties;
    private final String cookieSameSite;

    public CookieService(AuthProperties authProperties) {
        this(authProperties, "Lax");
    }

    @Autowired
    public CookieService(
        AuthProperties authProperties,
        @Value("${app.auth.cookie-same-site:Lax}") String cookieSameSite
    ) {
        this.authProperties = authProperties;
        this.cookieSameSite = (cookieSameSite == null || cookieSameSite.isBlank()) ? "Lax" : cookieSameSite.trim();
    }

    public ResponseCookie createAccessCookie(String token) {
        return buildCookie(
            ACCESS_COOKIE,
            token,
            "/api",
            Duration.ofMinutes(authProperties.accessTokenTtlMinutes())
        );
    }

    public ResponseCookie createRefreshCookie(String token) {
        return buildCookie(
            REFRESH_COOKIE,
            token,
            "/api/v1/auth",
            Duration.ofDays(authProperties.refreshTokenTtlDays())
        );
    }

    public ResponseCookie clearAccessCookie() {
        return buildCookie(ACCESS_COOKIE, "", "/api", Duration.ZERO);
    }

    public ResponseCookie clearRefreshCookie() {
        return buildCookie(REFRESH_COOKIE, "", "/api/v1/auth", Duration.ZERO);
    }

    private ResponseCookie buildCookie(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value)
            .httpOnly(true)
            .secure(authProperties.cookieSecure())
            .sameSite(cookieSameSite)
            .path(path)
            .maxAge(maxAge)
            .build();
    }
}

