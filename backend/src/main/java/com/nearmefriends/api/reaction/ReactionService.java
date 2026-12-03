package com.nearmefriends.api.reaction;

import com.nearmefriends.api.common.SocialEvents.PostLikedEvent;
import com.nearmefriends.api.post.Post;
import com.nearmefriends.api.post.PostAccessService;
import com.nearmefriends.api.reaction.ReactionDtos.PostReactionStats;
import com.nearmefriends.api.reaction.ReactionDtos.ReactionSummaryResponse;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class ReactionService {

    private final PostReactionRepository reactionRepository;
    private final PostAccessService postAccessService;
    private final ApplicationEventPublisher eventPublisher;

    public ReactionService(
        PostReactionRepository reactionRepository,
        PostAccessService postAccessService,
        ApplicationEventPublisher eventPublisher
    ) {
        this.reactionRepository = reactionRepository;
        this.postAccessService = postAccessService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public ReactionSummaryResponse toggleReaction(UUID actorId, UUID postId, ReactionType requestedType) {
        Post post = postAccessService.loadReadablePost(actorId, postId);
        ReactionType type = requestedType != null ? requestedType : ReactionType.LIKE;

        Optional<PostReaction> existingOpt = reactionRepository.findByPostIdAndUserId(postId, actorId);
        boolean likedByMe;
        ReactionType finalType;

        if (existingOpt.isPresent()) {
            PostReaction existing = existingOpt.get();
            if (existing.getReactionType() == type) {
                reactionRepository.delete(existing);
                likedByMe = false;
                finalType = null;
            } else {
                existing.setReactionType(type);
                reactionRepository.save(existing);
                likedByMe = true;
                finalType = type;
            }
        } else {
            PostReaction reaction = new PostReaction();
            reaction.setPostId(postId);
            reaction.setUserId(actorId);
            reaction.setReactionType(type);
            try {
                reactionRepository.save(reaction);
            } catch (DataIntegrityViolationException ignored) {
                // Concurrent duplicate reaction insert already recorded
            }
            likedByMe = true;
            finalType = type;
            if (!post.getAuthorId().equals(actorId)) {
                eventPublisher.publishEvent(new PostLikedEvent(postId, post.getAuthorId(), actorId));
            }
        }

        long count = reactionRepository.countByPostId(postId);
        return new ReactionSummaryResponse(postId, likedByMe, finalType, count);
    }

    @Transactional
    public void removeReaction(UUID actorId, UUID postId) {
        postAccessService.loadReadablePost(actorId, postId);
        reactionRepository.findByPostIdAndUserId(postId, actorId)
            .ifPresent(reactionRepository::delete);
    }

    @Transactional(readOnly = true)
    public Map<UUID, PostReactionStats> summarizeByPostIds(UUID viewerId, Collection<UUID> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, Long> counts = new HashMap<>();
        for (Object[] row : reactionRepository.countByPostIds(postIds)) {
            counts.put((UUID) row[0], ((Number) row[1]).longValue());
        }
        Map<UUID, ReactionType> viewerReactions = reactionRepository.findByUserIdAndPostIdIn(viewerId, postIds).stream()
            .collect(Collectors.toMap(PostReaction::getPostId, PostReaction::getReactionType, (a, b) -> a));

        Map<UUID, PostReactionStats> result = new HashMap<>();
        for (UUID postId : postIds) {
            result.put(postId, new PostReactionStats(counts.getOrDefault(postId, 0L), viewerReactions.get(postId)));
        }
        return result;
    }
}
