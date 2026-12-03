package com.nearmefriends.api.safety;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class SafetyDtos {

    private SafetyDtos() {
    }

    public record BlockedUserSummary(
        UUID userId,
        String displayName,
        String avatarUrl,
        Instant blockedAt
    ) {
    }

    public record CreateReportRequest(
        @NotNull(message = "Target type is required")
        ReportTargetType targetType,

        @NotNull(message = "Target ID is required")
        UUID targetId,

        @NotBlank(message = "Reason is required")
        @Size(max = 64, message = "Reason cannot exceed 64 characters")
        String reason,

        @Size(max = 1000, message = "Details cannot exceed 1000 characters")
        String details
    ) {
    }

    public record ReportView(
        UUID id,
        UUID reporterId,
        ReportTargetType targetType,
        UUID targetId,
        String reason,
        String details,
        ReportStatus status,
        UUID reviewedBy,
        Instant reviewedAt,
        Instant createdAt
    ) {
        public static ReportView from(Report report) {
            return new ReportView(
                report.getId(),
                report.getReporterId(),
                report.getTargetType(),
                report.getTargetId(),
                report.getReason(),
                report.getDetails(),
                report.getStatus(),
                report.getReviewedBy(),
                report.getReviewedAt(),
                report.getCreatedAt()
            );
        }
    }
}
