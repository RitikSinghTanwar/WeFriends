package com.nearmefriends.api.common;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class ReactionUtils {

    public static final Set<String> ALLOWED_EMOJIS = Set.of(
        "❤️", "👍", "😂", "😮", "🔥", "👏", "😢", "🙏"
    );

    private ReactionUtils() {
    }

    public record ReactionBadge(
        String emoji,
        long count,
        boolean reactedByViewer,
        List<UUID> reactorIds
    ) {
    }

    public record RawReaction(String emoji, UUID userId) {
    }

    public static String normalizeEmoji(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException("Reaction emoji is required");
        }
        String trimmed = raw.trim();
        if (!ALLOWED_EMOJIS.contains(trimmed)) {
            throw new BadRequestException("Unsupported reaction emoji");
        }
        return trimmed;
    }

    public static List<ReactionBadge> summarize(List<RawReaction> rows, UUID viewerId) {
        if (rows == null || rows.isEmpty()) {
            return List.of();
        }
        Map<String, List<UUID>> byEmoji = new LinkedHashMap<>();
        for (RawReaction row : rows) {
            byEmoji.computeIfAbsent(row.emoji(), k -> new java.util.ArrayList<>()).add(row.userId());
        }
        return byEmoji.entrySet().stream()
            .map(entry -> new ReactionBadge(
                entry.getKey(),
                entry.getValue().size(),
                viewerId != null && entry.getValue().contains(viewerId),
                List.copyOf(entry.getValue())
            ))
            .toList();
    }
}
