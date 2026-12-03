package com.nearmefriends.api.safety;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.UserBlockedEvent;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.safety.SafetyDtos.BlockedUserSummary;
import com.nearmefriends.api.safety.SafetyDtos.CreateReportRequest;
import com.nearmefriends.api.safety.SafetyDtos.ReportView;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class SafetyService {

    private final UserBlockRepository blockRepository;
    private final ReportRepository reportRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final MediaStorageService mediaStorageService;
    private final ApplicationEventPublisher eventPublisher;

    public SafetyService(
        UserBlockRepository blockRepository,
        ReportRepository reportRepository,
        UserRepository userRepository,
        UserProfileRepository profileRepository,
        MediaStorageService mediaStorageService,
        ApplicationEventPublisher eventPublisher
    ) {
        this.blockRepository = blockRepository;
        this.reportRepository = reportRepository;
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.mediaStorageService = mediaStorageService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public BlockedUserSummary blockUser(UUID blockerId, UUID targetUserId) {
        if (blockerId.equals(targetUserId)) {
            throw new BadRequestException("Cannot block yourself");
        }
        User target = userRepository.findById(targetUserId)
            .orElseThrow(() -> new NotFoundException("User not found"));

        UserBlockId id = new UserBlockId(blockerId, targetUserId);
        UserBlock saved = blockRepository.findById(id).orElseGet(() -> {
            UserBlock block = new UserBlock();
            block.setId(id);
            return blockRepository.save(block);
        });

        eventPublisher.publishEvent(new UserBlockedEvent(blockerId, targetUserId));
        UserProfile profile = profileRepository.findById(targetUserId).orElse(null);
        return toBlockedSummary(saved, target, profile);
    }

    @Transactional
    public void unblockUser(UUID blockerId, UUID targetUserId) {
        UserBlockId id = new UserBlockId(blockerId, targetUserId);
        UserBlock block = blockRepository.findById(id)
            .orElseThrow(() -> new NotFoundException("Block entry not found"));
        blockRepository.delete(block);
    }

    @Transactional(readOnly = true)
    public List<BlockedUserSummary> listBlockedUsers(UUID blockerId) {
        List<UserBlock> blocks = blockRepository.findByIdBlockerIdOrderByCreatedAtDesc(blockerId);
        if (blocks.isEmpty()) {
            return List.of();
        }
        List<UUID> blockedIds = blocks.stream().map(b -> b.getId().blockedId()).toList();
        Map<UUID, User> users = userRepository.findAllById(blockedIds).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<UUID, UserProfile> profiles = profileRepository.findAllById(blockedIds).stream()
            .collect(Collectors.toMap(UserProfile::getUserId, Function.identity()));

        return blocks.stream()
            .filter(b -> users.containsKey(b.getId().blockedId()))
            .map(b -> toBlockedSummary(
                b,
                users.get(b.getId().blockedId()),
                profiles.get(b.getId().blockedId())
            ))
            .toList();
    }

    @Transactional
    public ReportView submitReport(UUID reporterId, CreateReportRequest request) {
        if (request.targetType() == ReportTargetType.USER && reporterId.equals(request.targetId())) {
            throw new BadRequestException("Cannot report yourself");
        }
        Report report = new Report();
        report.setReporterId(reporterId);
        report.setTargetType(request.targetType());
        report.setTargetId(request.targetId());
        report.setReason(request.reason().trim());
        report.setDetails(request.details() != null ? request.details().trim() : null);
        report.setStatus(ReportStatus.OPEN);
        return ReportView.from(reportRepository.save(report));
    }

    @Transactional(readOnly = true)
    public List<ReportView> listMyReports(UUID reporterId) {
        return reportRepository.findByReporterIdOrderByCreatedAtDesc(reporterId).stream()
            .map(ReportView::from)
            .toList();
    }

    @Transactional(readOnly = true)
    public Page<Report> listReportsForTriage(ReportStatus status, int page, int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, 50));
        PageRequest pageable = PageRequest.of(clampedPage, clampedSize);
        return status != null
            ? reportRepository.findByStatusOrderByCreatedAtDesc(status, pageable)
            : reportRepository.findAllByOrderByCreatedAtDesc(pageable);
    }

    @Transactional(readOnly = true)
    public Report findReportOrThrow(UUID reportId) {
        return reportRepository.findById(reportId)
            .orElseThrow(() -> new NotFoundException("Report not found"));
    }

    @Transactional
    public Report saveReport(Report report) {
        return reportRepository.save(report);
    }

    @Transactional(readOnly = true)
    public long countReportsByStatus(ReportStatus status) {
        return reportRepository.countByStatus(status);
    }

    private BlockedUserSummary toBlockedSummary(UserBlock block, User target, UserProfile profile) {
        String name = profile != null ? profile.getDisplayName() : target.getFullName();
        String avatar = profile != null ? mediaStorageService.resolveMediaUrl(profile.getAvatarKey()) : null;
        return new BlockedUserSummary(target.getId(), name, avatar, block.getCreatedAt());
    }
}
