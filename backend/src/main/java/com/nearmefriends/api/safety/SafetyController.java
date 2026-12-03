package com.nearmefriends.api.safety;

import com.nearmefriends.api.safety.SafetyDtos.BlockedUserSummary;
import com.nearmefriends.api.safety.SafetyDtos.CreateReportRequest;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1")
public class SafetyController {

    private final SafetyService safetyService;

    public SafetyController(SafetyService safetyService) {
        this.safetyService = safetyService;
    }

    @GetMapping("/blocks")
    public List<BlockedUserSummary> listBlockedUsers(@AuthenticationPrincipal AuthenticatedUser principal) {
        return safetyService.listBlockedUsers(principal.userId());
    }

    @PostMapping("/blocks/{targetUserId}")
    public ResponseEntity<BlockedUserSummary> blockUser(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID targetUserId
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(safetyService.blockUser(principal.userId(), targetUserId));
    }

    @DeleteMapping("/blocks/{targetUserId}")
    public ResponseEntity<Void> unblockUser(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID targetUserId
    ) {
        safetyService.unblockUser(principal.userId(), targetUserId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reports")
    public ResponseEntity<ReportView> submitReport(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreateReportRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(safetyService.submitReport(principal.userId(), request));
    }

    @GetMapping("/reports/me")
    public List<ReportView> listMyReports(@AuthenticationPrincipal AuthenticatedUser principal) {
        return safetyService.listMyReports(principal.userId());
    }
}
