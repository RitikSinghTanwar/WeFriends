package com.nearmefriends.api.post;

import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!dev-no-db")
public class PostAccessService {

    private final PostRepository postRepository;
    private final UserRepository userRepository;
    private final PrivacySettingsRepository privacyRepository;
    private final RelationshipAccessLookup relationshipAccessLookup;

    public PostAccessService(
        PostRepository postRepository,
        UserRepository userRepository,
        PrivacySettingsRepository privacyRepository,
        RelationshipAccessLookup relationshipAccessLookup
    ) {
        this.postRepository = postRepository;
        this.userRepository = userRepository;
        this.privacyRepository = privacyRepository;
        this.relationshipAccessLookup = relationshipAccessLookup;
    }

    @Transactional(readOnly = true)
    public Post loadReadablePost(UUID viewerId, UUID postId) {
        Post post = postRepository.findById(postId)
            .filter(p -> !p.isDeleted())
            .orElseThrow(() -> new NotFoundException("Post not found"));
        verifyCanView(viewerId, post);
        return post;
    }

    @Transactional(readOnly = true)
    public Post loadOwnedPost(UUID actorId, UUID postId) {
        Post post = postRepository.findById(postId)
            .filter(p -> !p.isDeleted())
            .orElseThrow(() -> new NotFoundException("Post not found"));
        if (!post.getAuthorId().equals(actorId)) {
            throw new ForbiddenException("Only the post author can modify this post");
        }
        return post;
    }

    public void verifyCanView(UUID viewerId, Post post) {
        if (post.isDeleted()) {
            throw new NotFoundException("Post not found");
        }
        User author = userRepository.findById(post.getAuthorId())
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("Post not found"));

        if (viewerId.equals(author.getId())) {
            return;
        }
        if (relationshipAccessLookup.isBlockedEitherWay(viewerId, author.getId())) {
            throw new NotFoundException("Post not found");
        }

        PrivacySettings privacy = privacyRepository.findById(author.getId()).orElse(null);
        ProfileVisibility profileVisibility = privacy != null
            ? privacy.getProfileVisibility()
            : ProfileVisibility.PUBLIC_NEARBY;

        if (profileVisibility == ProfileVisibility.PRIVATE) {
            throw new ForbiddenException("This post is private");
        }

        boolean areFriends = relationshipAccessLookup.areFriends(viewerId, author.getId());
        if (profileVisibility == ProfileVisibility.FRIENDS_ONLY && !areFriends) {
            throw new ForbiddenException("This post is visible to friends only");
        }
        if (post.getVisibility() == PostVisibility.FRIENDS && !areFriends) {
            throw new ForbiddenException("This post is visible to friends only");
        }
    }
}
