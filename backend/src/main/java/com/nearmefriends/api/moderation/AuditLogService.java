package com.nearmefriends.api.moderation;

import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    public AuditLogService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional
    public AuditLog record(
        UUID actorId,
        String actorRole,
        String action,
        String entityType,
        UUID entityId,
        Map<String, Object> metadata
    ) {
        AuditLog log = new AuditLog();
        log.setActorId(actorId);
        log.setActorRole(actorRole);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setMetadata(metadata);
        return auditLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public Page<AuditLog> listRecent(int page, int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, 50));
        return auditLogRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(clampedPage, clampedSize));
    }
}
