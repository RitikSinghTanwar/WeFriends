package com.nearmefriends.api.chat;

import com.nearmefriends.api.chat.ChatDtos.KlipyStickerItem;
import com.nearmefriends.api.chat.ChatDtos.KlipyStickerSearchResponse;
import com.nearmefriends.api.config.KlipyProperties;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class KlipyStickerService {

    private static final Logger log = LoggerFactory.getLogger(KlipyStickerService.class);
    private static final String DEFAULT_BASE_URL = "https://api.klipy.com/api/v1";

    private final KlipyProperties properties;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public KlipyStickerService(@Autowired(required = false) KlipyProperties properties) {
        this.properties = properties;
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();
        this.objectMapper = new ObjectMapper();
    }

    public KlipyStickerSearchResponse searchStickers(UUID actorId, String query, int page, int perPage) {
        String apiKey = properties != null && properties.apiKey() != null
            ? properties.apiKey().trim()
            : "";
        if (apiKey.isEmpty()) {
            return new KlipyStickerSearchResponse(false, List.of(), false);
        }

        String baseUrl = properties.apiBaseUrl() != null && !properties.apiBaseUrl().isBlank()
            ? properties.apiBaseUrl().trim().replaceAll("/$", "")
            : DEFAULT_BASE_URL;
        String trimmedQuery = query != null ? query.trim() : "";
        int clampedPage = Math.max(1, page);
        int clampedPerPage = Math.max(8, Math.min(perPage, 36));
        String encodedCustomer = URLEncoder.encode(actorId.toString(), StandardCharsets.UTF_8);

        String endpoint = trimmedQuery.isEmpty()
            ? String.format(
                "%s/%s/stickers/trending?page=%d&per_page=%d&customer_id=%s&content_filter=medium",
                baseUrl,
                URLEncoder.encode(apiKey, StandardCharsets.UTF_8),
                clampedPage,
                clampedPerPage,
                encodedCustomer
            )
            : String.format(
                "%s/%s/stickers/search?q=%s&page=%d&per_page=%d&customer_id=%s&content_filter=medium",
                baseUrl,
                URLEncoder.encode(apiKey, StandardCharsets.UTF_8),
                URLEncoder.encode(trimmedQuery, StandardCharsets.UTF_8),
                clampedPage,
                clampedPerPage,
                encodedCustomer
            );

        try {
            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .timeout(Duration.ofSeconds(8))
                .header("Accept", "application/json")
                .GET()
                .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("[KLIPY] Sticker API returned status={}", response.statusCode());
                return new KlipyStickerSearchResponse(true, List.of(), false);
            }
            return parseResponse(response.body());
        } catch (Exception ex) {
            log.warn("[KLIPY] Sticker fetch error: {}", ex.getMessage());
            return new KlipyStickerSearchResponse(true, List.of(), false);
        }
    }

    private KlipyStickerSearchResponse parseResponse(String jsonBody) {
        JsonNode root = objectMapper.readTree(jsonBody);
        JsonNode dataNode = root.path("data");
        JsonNode itemsNode = dataNode.path("data");
        if (!itemsNode.isArray()) {
            itemsNode = root.path("results");
        }
        List<KlipyStickerItem> items = new ArrayList<>();
        if (itemsNode.isArray()) {
            for (JsonNode entry : itemsNode) {
                String id = textOrFallback(entry.path("id"), textOrFallback(entry.path("slug"), UUID.randomUUID().toString()));
                String title = textOrFallback(entry.path("title"), "Sticker");
                String mediaUrl = firstNonBlankUrl(
                    nodeUrl(entry.path("file").path("hd").path("webp").path("url")),
                    nodeUrl(entry.path("file").path("md").path("webp").path("url")),
                    nodeUrl(entry.path("file").path("sm").path("webp").path("url")),
                    nodeUrl(entry.path("image").path("url")),
                    nodeUrl(entry.path("file").path("hd").path("gif").path("url")),
                    nodeUrl(entry.path("file").path("hd").path("png").path("url")),
                    nodeUrl(entry.path("preview").path("url"))
                );
                String previewUrl = firstNonBlankUrl(
                    nodeUrl(entry.path("preview").path("url")),
                    nodeUrl(entry.path("file").path("sm").path("webp").path("url")),
                    nodeUrl(entry.path("file").path("xs").path("webp").path("url")),
                    mediaUrl
                );
                if (mediaUrl == null || mediaUrl.isBlank()) {
                    continue;
                }
                boolean animated = !mediaUrl.endsWith(".png") && !mediaUrl.endsWith(".jpg");
                items.add(new KlipyStickerItem(id, title, mediaUrl, previewUrl, animated));
            }
        }
        boolean hasNext = dataNode.path("has_next").asBoolean(false);
        return new KlipyStickerSearchResponse(true, items, hasNext);
    }

    private static String nodeUrl(JsonNode node) {
        return node != null && !node.isMissingNode() && !node.isNull() && node.isString()
            ? node.asString()
            : null;
    }

    private static String textOrFallback(JsonNode node, String fallback) {
        String val = node == null || node.isMissingNode() || node.isNull() ? "" : node.asString("");
        return val.isBlank() ? fallback : val;
    }

    private static String firstNonBlankUrl(String... candidates) {
        for (String c : candidates) {
            if (c != null && !c.isBlank() && (c.startsWith("https://") || c.startsWith("http://"))) {
                return c;
            }
        }
        return null;
    }
}
