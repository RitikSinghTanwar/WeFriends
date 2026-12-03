package com.nearmefriends.api.security;

import com.nearmefriends.api.config.AuthProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private static final String DEFAULT_DEV_PREFIX = "dev-only-";
    private final AuthProperties authProperties;
    private final Environment environment;
    private SecretKey signingKey;

    public JwtService(AuthProperties authProperties, Environment environment) {
        this.authProperties = authProperties;
        this.environment = environment;
    }

    @PostConstruct
    void init() {
        String secret = authProperties.jwtSecret();
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("app.auth.jwt-secret must be at least 32 bytes");
        }
        if (environment.acceptsProfiles(Profiles.of("prod")) && secret.startsWith(DEFAULT_DEV_PREFIX)) {
            throw new IllegalStateException("Production profile cannot use the default development JWT secret");
        }
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateAccessToken(UUID userId, String email, List<String> roles) {
        Instant now = Instant.now();
        Instant expiry = now.plus(authProperties.accessTokenTtlMinutes(), ChronoUnit.MINUTES);
        return Jwts.builder()
            .subject(userId.toString())
            .claim("email", email)
            .claim("roles", roles)
            .issuedAt(Date.from(now))
            .expiration(Date.from(expiry))
            .signWith(signingKey)
            .compact();
    }

    public AuthenticatedUser parseAccessToken(String token) {
        try {
            Claims claims = Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();

            UUID userId = UUID.fromString(claims.getSubject());
            String email = claims.get("email", String.class);
            List<?> rawRoles = claims.get("roles", List.class);
            List<String> roles = rawRoles == null
                ? List.of()
                : rawRoles.stream().map(Object::toString).toList();
            return new AuthenticatedUser(userId, email, roles);
        } catch (JwtException | IllegalArgumentException ex) {
            return null;
        }
    }
}

