package com.nearmefriends.api.moderation;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.ContentRemovedEvent;
import com.nearmefriends.api.common.SocialEvents.UserStatusModeratedEvent;
import com.nearmefriends.api.safety.Report;
import com.nearmefriends.api.safety.ReportStatus;
import com.nearmefriends.api.safety.ReportTargetType;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.safety.SafetyService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class ModerationService {

    private final SafetyService safetyService;
    private final ModerationActionRepository moderationActionRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final ApplicationEventPublisher eventPublisher;

    public ModerationService(
        SafetyService safetyService,
        ModerationActionRepository moderationActionRepository,
        UserRepository userRepository,
        AuditLogService auditLogService,
        ApplicationEventPublisher eventPublisher
    ) {
        this.safetyService = safetyService;
        this.moderationActionRepository = moderationActionRepository;
        this.userRepository = userRepository;
        this.auditLogService = auditLogService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public Page<ReportView> listReports(ReportStatus status, int page, int size) {
        return safetyService.listReportsForTriage(status, page, size).map(ReportView::from);
    }

    @Transactional
    public ReportView reviewReport(
        UUID adminId,
        String adminRole,
        UUID reportId,
        ReportStatus newStatus,
        ModerationActionType actionType,
        String reason,
        Integer suspendDays,
        UUID overrideTargetUserId
    ) {
        Report report = safetyService.findReportOrThrow(reportId);
        report.setStatus(newStatus);
        report.setReviewedBy(adminId);
        report.setReviewedAt(Instant.now());
        Report savedReport = safetyService.saveReport(report);

        if (actionType != null) {
            if (reason == null || reason.isBlank()) {
                throw new BadRequestException("Moderation reason is required when applying an action");
            }
            UUID targetUserId = overrideTargetUserId != null
                ? overrideTargetUserId
                : (report.getTargetType() == ReportTargetType.USER ? report.getTargetId() : null);

            if (actionType == ModerationActionType.REMOVE_CONTENT) {
                eventPublisher.publishEvent(
                    new ContentRemovedEvent(report.getTargetType().name(), report.getTargetId())
                );
            }

            if (targetUserId != null) {
                applyAccountAction(
                    adminId,
                    adminRole,
                    targetUserId,
                    reportId,
                    actionType,
                    reason.trim(),
                    suspendDays
                );
            } else {
                auditLogService.record(
                    adminId,
                    adminRole,
                    "REPORT_" + actionType.name(),
                    report.getTargetType().name(),
                    report.getTargetId(),
                    Map.of("reportId", reportId.toString(), "reason", reason.trim())
                );
            }
        } else {
            auditLogService.record(
                adminId,
                adminRole,
                "REPORT_STATUS_" + newStatus.name(),
                "REPORT",
                reportId,
                Map.of("status", newStatus.name())
            );
        }

        return ReportView.from(savedReport);
    }

    @Transactional
    public User applyAccountAction(
        UUID adminId,
        String adminRole,
        UUID targetUserId,
        UUID reportId,
        ModerationActionType actionType,
        String reason,
        Integer suspendDays
    ) {
        if (adminId.equals(targetUserId)
            && (actionType == ModerationActionType.SUSPEND || actionType == ModerationActionType.BAN)) {
            throw new BadRequestException("Administrators cannot suspend or ban themselves");
        }
        User target = userRepository.findById(targetUserId)
            .orElseThrow(() -> new NotFoundException("Target user not found"));

        if (actionType == ModerationActionType.SUSPEND) {
            target.setStatus(UserStatus.SUSPENDED);
        } else if (actionType == ModerationActionType.BAN) {
            target.setStatus(UserStatus.BANNED);
        } else if (actionType == ModerationActionType.RESTORE) {
            target.setStatus(UserStatus.ACTIVE);
        }
        User savedUser = userRepository.save(target);

        ModerationAction action = new ModerationAction();
        action.setReportId(reportId);
        action.setTargetUserId(targetUserId);
        action.setAdminId(adminId);
        action.setActionType(actionType);
        action.setReason(reason);
        if (actionType == ModerationActionType.SUSPEND && suspendDays != null && suspendDays > 0) {
            action.setExpiresAt(Instant.now().plus(suspendDays, ChronoUnit.DAYS));
        }
        moderationActionRepository.save(action);

        if (actionType == ModerationActionType.SUSPEND
            || actionType == ModerationActionType.BAN
            || actionType == ModerationActionType.RESTORE) {
            eventPublisher.publishEvent(new UserStatusModeratedEvent(targetUserId, savedUser.getStatus().name()));
        }

        auditLogService.record(
            adminId,
            adminRole,
            "MODERATION_" + actionType.name(),
            "USER",
            targetUserId,
            Map.of(
                "newStatus", savedUser.getStatus().name(),
                "reason", reason
            )
        );
        return savedUser;
    }
}
