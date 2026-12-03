package com.nearmefriends.api.admin;

import com.nearmefriends.api.moderation.AuditLog;
import com.nearmefriends.api.moderation.ModerationActionType;
import com.nearmefriends.api.safety.ReportStatus;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AdminDtos {

    private AdminDtos() {
    }

    public record AdminStatsResponse(
        long totalUsers,
        long activeUsers,
        long suspendedUsers,
        long bannedUsers,
        long openReports,
        long underReviewReports
    ) {
    }

    public record AdminUserSummary(
        UUID id,
        String email,
        String fullName,
        String city,
        UserStatus status,
        Instant createdAt
    ) {
        public static AdminUserSummary from(User user) {
            return new AdminUserSummary(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getCity(),
                user.getStatus(),
                user.getCreatedAt()
            );
        }
    }

    public record AdminUserPageResponse(
        List<AdminUserSummary> items,
        int page,
        int size,
        boolean hasNext
    ) {
    }

    public record AdminUserStatusUpdateRequest(
        @NotNull(message = "Action type is required")
        ModerationActionType actionType,

        @NotBlank(message = "Reason is required")
        @Size(max = 500, message = "Reason cannot exceed 500 characters")
        String reason,

        Integer suspendDays
    ) {
    }

    public record AdminReportPageResponse(
        List<ReportView> items,
        int page,
        int size,
        boolean hasNext
    ) {
    }

    public record ReviewReportRequest(
        @NotNull(message = "Report status is required")
        ReportStatus status,

        ModerationActionType actionType,

        @Size(max = 500, message = "Reason cannot exceed 500 characters")
        String reason,

        Integer suspendDays,

        UUID targetUserId
    ) {
    }

    public record CreateInterestRequest(
        @NotBlank(message = "Slug is required")
        @Size(max = 64)
        String slug,

        @NotBlank(message = "Name is required")
        @Size(max = 80)
        String name,

        @NotBlank(message = "Category is required")
        @Size(max = 64)
        String category,

        @Size(max = 64)
        String icon
    ) {
    }

    public record UpdateInterestActiveRequest(boolean active) {
    }

    public record AuditLogView(
        UUID id,
        UUID actorId,
        String actorRole,
        String action,
        String entityType,
        UUID entityId,
        Map<String, Object> metadata,
        Instant createdAt
    ) {
        public static AuditLogView from(AuditLog log) {
            return new AuditLogView(
                log.getId(),
                log.getActorId(),
                log.getActorRole(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getMetadata(),
                log.getCreatedAt()
            );
        }
    }

    public record AuditLogPageResponse(
        List<AuditLogView> items,
        int page,
        int size,
        boolean hasNext
    ) {
    }
}
