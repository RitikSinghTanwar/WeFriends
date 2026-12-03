package com.nearmefriends.api.admin;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.auth.AuthModerationListener;
import com.nearmefriends.api.auth.RefreshTokenRepository;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.SocialEvents.ContentRemovedEvent;
import com.nearmefriends.api.common.SocialEvents.UserStatusModeratedEvent;
import com.nearmefriends.api.moderation.AuditLogService;
import com.nearmefriends.api.moderation.ModerationActionRepository;
import com.nearmefriends.api.moderation.ModerationActionType;
import com.nearmefriends.api.moderation.ModerationService;
import com.nearmefriends.api.safety.Report;
import com.nearmefriends.api.safety.ReportStatus;
import com.nearmefriends.api.safety.ReportTargetType;
import com.nearmefriends.api.safety.SafetyService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
class AdminAndModerationServiceTest {

    @Mock
    private SafetyService safetyService;
    @Mock
    private ModerationActionRepository moderationActionRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    private ModerationService moderationService;

    @BeforeEach
    void setUp() {
        moderationService = new ModerationService(
            safetyService,
            moderationActionRepository,
            userRepository,
            auditLogService,
            eventPublisher
        );
    }

    @Test
    void applyAccountActionPreventsSelfSuspendAndEmitsTokenRevocationEvent() {
        UUID adminId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();

        assertThrows(
            BadRequestException.class,
            () -> moderationService.applyAccountAction(
                adminId, "ROLE_ADMIN", adminId, null, ModerationActionType.BAN, "Test", null
            )
        );

        User target = new User();
        target.setId(targetId);
        target.setEmail("target@example.com");
        target.setFullName("Target");
        target.setPasswordHash("hashed");
        target.setDateOfBirth(LocalDate.now().minusYears(25));
        target.setStatus(UserStatus.ACTIVE);

        when(userRepository.findById(targetId)).thenReturn(Optional.of(target));
        when(userRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        User suspended = moderationService.applyAccountAction(
            adminId, "ROLE_ADMIN", targetId, null, ModerationActionType.SUSPEND, "Policy violation", 7
        );
        assertEquals(UserStatus.SUSPENDED, suspended.getStatus());
        verify(moderationActionRepository).save(any());
        verify(eventPublisher).publishEvent(new UserStatusModeratedEvent(targetId, "SUSPENDED"));
        verify(auditLogService).record(eq(adminId), eq("ROLE_ADMIN"), eq("MODERATION_SUSPEND"), eq("USER"), eq(targetId), any());

        AuthModerationListener authListener = new AuthModerationListener(refreshTokenRepository);
        authListener.onUserStatusModerated(new UserStatusModeratedEvent(targetId, "SUSPENDED"));
        verify(refreshTokenRepository).revokeAllUserTokens(eq(targetId), any());
    }

    @Test
    void reviewReportWithRemoveContentEmitsContentRemovedEvent() {
        UUID adminId = UUID.randomUUID();
        UUID reportId = UUID.randomUUID();
        UUID postId = UUID.randomUUID();

        Report report = new Report();
        report.setId(reportId);
        report.setReporterId(UUID.randomUUID());
        report.setTargetType(ReportTargetType.POST);
        report.setTargetId(postId);
        report.setReason("HARASSMENT");
        report.setStatus(ReportStatus.OPEN);

        when(safetyService.findReportOrThrow(reportId)).thenReturn(report);
        when(safetyService.saveReport(any())).thenAnswer(inv -> inv.getArgument(0));

        var reviewed = moderationService.reviewReport(
            adminId,
            "ROLE_MODERATOR",
            reportId,
            ReportStatus.RESOLVED,
            ModerationActionType.REMOVE_CONTENT,
            "Violates community guidelines",
            null,
            null
        );
        assertEquals(ReportStatus.RESOLVED, reviewed.status());
        verify(eventPublisher).publishEvent(new ContentRemovedEvent("POST", postId));
        verify(auditLogService).record(eq(adminId), eq("ROLE_MODERATOR"), eq("REPORT_REMOVE_CONTENT"), eq("POST"), eq(postId), any());
    }
}
