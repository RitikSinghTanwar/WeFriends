package com.nearmefriends.api.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.call")
public record CallProperties(
    List<String> stunUrls,
    List<String> turnUrls,
    String turnUsername,
    String turnCredential
) {
}
