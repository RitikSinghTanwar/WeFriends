package com.nearmefriends.api.admin;

import com.nearmefriends.api.admin.AdminDtos.AdminReportPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminStatsResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminUserPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminUserStatusUpdateRequest;
import com.nearmefriends.api.admin.AdminDtos.AdminUserSummary;
import com.nearmefriends.api.admin.AdminDtos.AuditLogPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AuditLogView;
import com.nearmefriends.api.admin.AdminDtos.CreateInterestRequest;
import com.nearmefriends.api.admin.AdminDtos.ReviewReportRequest;
import com.nearmefriends.api.interest.InterestDtos.AdminInterestDto;
import com.nearmefriends.api.interest.InterestService;
import com.nearmefriends.api.moderation.AuditLog;
import com.nearmefriends.api.moderation.AuditLogService;
import com.nearmefriends.api.moderation.ModerationService;
import com.nearmefriends.api.safety.ReportStatus;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.safety.SafetyService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class AdminService {

    private final UserRepository userRepository;
    private final SafetyService safetyService;
    private final ModerationService moderationService;
    private final InterestService interestService;
    private final AuditLogService auditLogService;

    public AdminService(
        UserRepository userRepository,
        SafetyService safetyService,
        ModerationService moderationService,
        InterestService interestService,
        AuditLogService auditLogService
    ) {
        this.userRepository = userRepository;
        this.safetyService = safetyService;
        this.moderationService = moderationService;
        this.interestService = interestService;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public AdminStatsResponse getStats() {
        return new AdminStatsResponse(
            userRepository.count(),
            userRepository.countByStatus(UserStatus.ACTIVE),
            userRepository.countByStatus(UserStatus.SUSPENDED),
            userRepository.countByStatus(UserStatus.BANNED),
            safetyService.countReportsByStatus(ReportStatus.OPEN),
            safetyService.countReportsByStatus(ReportStatus.UNDER_REVIEW)
        );
    }

    @Transactional(readOnly = true)
    public AdminUserPageResponse searchUsers(String query, UserStatus status, int page, int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, 50));
        Page<User> result = userRepository.searchAdminUsers(
            query != null ? query.trim() : null,
            status,
            PageRequest.of(clampedPage, clampedSize)
        );
        return new AdminUserPageResponse(
            result.getContent().stream().map(AdminUserSummary::from).toList(),
            result.getNumber(),
            result.getSize(),
            result.hasNext()
        );
    }

    @Transactional
    public AdminUserSummary updateUserStatus(
        UUID adminId,
        String adminRole,
        UUID targetUserId,
        AdminUserStatusUpdateRequest request
    ) {
        User updated = moderationService.applyAccountAction(
            adminId,
            adminRole,
            targetUserId,
            null,
            request.actionType(),
            request.reason().trim(),
            request.suspendDays()
        );
        return AdminUserSummary.from(updated);
    }

    @Transactional(readOnly = true)
    public AdminReportPageResponse listReports(ReportStatus status, int page, int size) {
        Page<ReportView> result = moderationService.listReports(status, page, size);
        return new AdminReportPageResponse(
            result.getContent(),
            result.getNumber(),
            result.getSize(),
            result.hasNext()
        );
    }

    @Transactional
    public ReportView reviewReport(
        UUID adminId,
        String adminRole,
        UUID reportId,
        ReviewReportRequest request
    ) {
        return moderationService.reviewReport(
            adminId,
            adminRole,
            reportId,
            request.status(),
            request.actionType(),
            request.reason(),
            request.suspendDays(),
            request.targetUserId()
        );
    }

    @Transactional(readOnly = true)
    public List<AdminInterestDto> listInterests() {
        return interestService.listAllInterests();
    }

    @Transactional
    public AdminInterestDto createInterest(UUID adminId, String adminRole, CreateInterestRequest request) {
        AdminInterestDto created = interestService.createInterest(
            request.slug(),
            request.name(),
            request.category(),
            request.icon()
        );
        auditLogService.record(
            adminId,
            adminRole,
            "INTEREST_CREATED",
            "INTEREST",
            created.id(),
            Map.of("slug", created.slug(), "name", created.name())
        );
        return created;
    }

    @Transactional
    public AdminInterestDto setInterestActive(UUID adminId, String adminRole, UUID interestId, boolean active) {
        AdminInterestDto updated = interestService.setInterestActive(interestId, active);
        auditLogService.record(
            adminId,
            adminRole,
            "INTEREST_TOGGLED",
            "INTEREST",
            interestId,
            Map.of("active", active)
        );
        return updated;
    }

    @Transactional(readOnly = true)
    public AuditLogPageResponse listAuditLogs(int page, int size) {
        Page<AuditLog> result = auditLogService.listRecent(page, size);
        return new AuditLogPageResponse(
            result.getContent().stream().map(AuditLogView::from).toList(),
            result.getNumber(),
            result.getSize(),
            result.hasNext()
        );
    }
}
