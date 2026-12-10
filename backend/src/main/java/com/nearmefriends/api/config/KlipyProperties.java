package com.nearmefriends.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.klipy")
public record KlipyProperties(
    String apiKey,
    String apiBaseUrl
) {
}
