package com.nearmefriends.api.interest;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ConflictException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.common.SocialEvents.ProfileUpdatedEvent;
import com.nearmefriends.api.interest.InterestDtos.AdminInterestDto;
import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class InterestService {

    private final InterestRepository interestRepository;
    private final UserInterestRepository userInterestRepository;
    private final ApplicationEventPublisher eventPublisher;

    public InterestService(
        InterestRepository interestRepository,
        UserInterestRepository userInterestRepository
    ) {
        this(interestRepository, userInterestRepository, null);
    }

    @Autowired
    public InterestService(
        InterestRepository interestRepository,
        UserInterestRepository userInterestRepository,
        @Autowired(required = false) ApplicationEventPublisher eventPublisher
    ) {
        this.interestRepository = interestRepository;
        this.userInterestRepository = userInterestRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public List<InterestDto> listActiveInterests() {
        return interestRepository.findAllByIsActiveTrueOrderByCategoryAscNameAsc().stream()
            .map(InterestDto::from)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminInterestDto> listAllInterests() {
        return interestRepository.findAllByOrderByCategoryAscNameAsc().stream()
            .map(AdminInterestDto::from)
            .toList();
    }

    @Transactional
    public AdminInterestDto createInterest(String slug, String name, String category, String icon) {
        String normalizedSlug = slug.trim().toLowerCase().replaceAll("[^a-z0-9-]+", "-");
        if (normalizedSlug.isBlank()) {
            throw new BadRequestException("Invalid interest slug");
        }
        String trimmedName = name.trim();
        if (interestRepository.existsBySlugIgnoreCase(normalizedSlug)
            || interestRepository.existsByNameIgnoreCase(trimmedName)) {
            throw new ConflictException("Interest with this slug or name already exists");
        }
        Interest interest = new Interest();
        interest.setSlug(normalizedSlug);
        interest.setName(trimmedName);
        interest.setCategory(category.trim());
        interest.setIcon(icon != null && !icon.isBlank() ? icon.trim() : "Sparkles");
        interest.setActive(true);
        return AdminInterestDto.from(interestRepository.save(interest));
    }

    @Transactional
    public AdminInterestDto setInterestActive(UUID interestId, boolean active) {
        Interest interest = interestRepository.findById(interestId)
            .orElseThrow(() -> new NotFoundException("Interest not found"));
        interest.setActive(active);
        return AdminInterestDto.from(interestRepository.save(interest));
    }

    @Transactional(readOnly = true)
    public List<InterestDto> getUserInterests(UUID userId) {
        return userInterestRepository.findActiveInterestsByUserId(userId).stream()
            .map(InterestDto::from)
            .toList();
    }

    @Transactional
    public List<InterestDto> replaceUserInterests(UUID userId, List<UUID> requestedIds) {
        Set<UUID> uniqueIds = new LinkedHashSet<>(requestedIds);
        List<Interest> activeMatches = uniqueIds.isEmpty()
            ? List.of()
            : interestRepository.findAllByIdInAndIsActiveTrue(List.copyOf(uniqueIds));

        if (activeMatches.size() != uniqueIds.size()) {
            throw new BadRequestException("One or more selected interests are invalid or inactive");
        }

        userInterestRepository.deleteByUserId(userId);
        userInterestRepository.flush();
        List<UserInterest> rows = uniqueIds.stream().map(interestId -> {
            UserInterest ui = new UserInterest();
            ui.setUserId(userId);
            ui.setInterestId(interestId);
            return ui;
        }).toList();
        userInterestRepository.saveAll(rows);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new ProfileUpdatedEvent(userId, "INTERESTS"));
        }

        return activeMatches.stream().map(InterestDto::from).toList();
    }
}

