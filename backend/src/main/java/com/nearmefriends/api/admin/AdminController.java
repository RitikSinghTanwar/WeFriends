package com.nearmefriends.api.admin;

import com.nearmefriends.api.admin.AdminDtos.AdminReportPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminStatsResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminUserPageResponse;
import com.nearmefriends.api.admin.AdminDtos.AdminUserStatusUpdateRequest;
import com.nearmefriends.api.admin.AdminDtos.AdminUserSummary;
import com.nearmefriends.api.admin.AdminDtos.AuditLogPageResponse;
import com.nearmefriends.api.admin.AdminDtos.CreateInterestRequest;
import com.nearmefriends.api.admin.AdminDtos.ReviewReportRequest;
import com.nearmefriends.api.admin.AdminDtos.UpdateInterestActiveRequest;
import com.nearmefriends.api.interest.InterestDtos.AdminInterestDto;
import com.nearmefriends.api.safety.ReportStatus;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.security.AuthenticatedUser;
import com.nearmefriends.api.user.UserStatus;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
@RequestMapping("/api/v1/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/stats")
    public AdminStatsResponse getStats() {
        return adminService.getStats();
    }

    @GetMapping("/users")
    public AdminUserPageResponse searchUsers(
        @RequestParam(required = false) String query,
        @RequestParam(required = false) UserStatus status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return adminService.searchUsers(query, status, page, size);
    }

    @PostMapping("/users/{userId}/status")
    public AdminUserSummary updateUserStatus(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID userId,
        @Valid @RequestBody AdminUserStatusUpdateRequest request
    ) {
        return adminService.updateUserStatus(principal.userId(), primaryRole(principal), userId, request);
    }

    @GetMapping("/reports")
    public AdminReportPageResponse listReports(
        @RequestParam(required = false) ReportStatus status,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return adminService.listReports(status, page, size);
    }

    @PostMapping("/reports/{reportId}/review")
    public ReportView reviewReport(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID reportId,
        @Valid @RequestBody ReviewReportRequest request
    ) {
        return adminService.reviewReport(principal.userId(), primaryRole(principal), reportId, request);
    }

    @GetMapping("/interests")
    public List<AdminInterestDto> listInterests() {
        return adminService.listInterests();
    }

    @PostMapping("/interests")
    public ResponseEntity<AdminInterestDto> createInterest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreateInterestRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(adminService.createInterest(principal.userId(), primaryRole(principal), request));
    }

    @PatchMapping("/interests/{interestId}")
    public AdminInterestDto updateInterestActive(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID interestId,
        @RequestBody UpdateInterestActiveRequest request
    ) {
        return adminService.setInterestActive(principal.userId(), primaryRole(principal), interestId, request.active());
    }

    @GetMapping("/audit-logs")
    public AuditLogPageResponse listAuditLogs(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return adminService.listAuditLogs(page, size);
    }

    private String primaryRole(AuthenticatedUser principal) {
        return principal.roles().contains("ROLE_ADMIN") ? "ROLE_ADMIN" : "ROLE_MODERATOR";
    }
}
