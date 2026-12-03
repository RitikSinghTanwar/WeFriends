package com.nearmefriends.api.post;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.post.PostDtos.CreatePostRequest;
import com.nearmefriends.api.post.PostDtos.PostMediaItem;
import com.nearmefriends.api.post.PostDtos.UpdatePostRequest;
import com.nearmefriends.api.post.PostDtos.UploadedPostMediaResponse;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.ProfileVisibility;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("!dev-no-db")
public class PostService {

    private static final Pattern SAFE_KEY_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]+$");
    private static final int MAX_PAGE_SIZE = 50;

    private final PostRepository postRepository;
    private final PostMediaRepository postMediaRepository;
    private final PostAccessService postAccessService;
    private final MediaStorageService mediaStorageService;
    private final RelationshipAccessLookup relationshipAccessLookup;
    private final UserRepository userRepository;
    private final PrivacySettingsRepository privacyRepository;

    public PostService(
        PostRepository postRepository,
        PostMediaRepository postMediaRepository,
        PostAccessService postAccessService,
        MediaStorageService mediaStorageService,
        RelationshipAccessLookup relationshipAccessLookup,
        UserRepository userRepository,
        PrivacySettingsRepository privacyRepository
    ) {
        this.postRepository = postRepository;
        this.postMediaRepository = postMediaRepository;
        this.postAccessService = postAccessService;
        this.mediaStorageService = mediaStorageService;
        this.relationshipAccessLookup = relationshipAccessLookup;
        this.userRepository = userRepository;
        this.privacyRepository = privacyRepository;
    }

    public UploadedPostMediaResponse uploadPostMedia(UUID userId, MultipartFile file) {
        String key = mediaStorageService.storePostMedia(userId, file);
        return new UploadedPostMediaResponse(key, mediaStorageService.resolveMediaUrl(key));
    }

    @Transactional
    public Post createPost(UUID authorId, CreatePostRequest request) {
        findActiveUserOrThrow(authorId);
        String trimmedContent = trimToNull(request.content());
        List<String> keys = sanitizeMediaKeys(authorId, request.mediaKeys());

        if (trimmedContent == null && keys.isEmpty()) {
            throw new BadRequestException("Post must contain text or at least one image");
        }

        Post post = new Post();
        post.setAuthorId(authorId);
        post.setContent(trimmedContent);
        post.setVisibility(request.visibility() != null ? request.visibility() : PostVisibility.FRIENDS);
        Post saved = postRepository.save(post);

        if (!keys.isEmpty()) {
            List<PostMedia> mediaRows = new ArrayList<>();
            for (int i = 0; i < keys.size(); i++) {
                PostMedia media = new PostMedia();
                media.setPostId(saved.getId());
                media.setObjectKey(keys.get(i));
                media.setMediaType("IMAGE");
                media.setSortOrder(i);
                mediaRows.add(media);
            }
            postMediaRepository.saveAll(mediaRows);
        }

        return saved;
    }

    @Transactional(readOnly = true)
    public Post getReadablePost(UUID viewerId, UUID postId) {
        return postAccessService.loadReadablePost(viewerId, postId);
    }

    @Transactional
    public Post updatePost(UUID actorId, UUID postId, UpdatePostRequest request) {
        Post post = postAccessService.loadOwnedPost(actorId, postId);
        String trimmedContent = trimToNull(request.content());
        List<PostMedia> existingMedia = postMediaRepository.findByPostIdInOrderBySortOrderAsc(List.of(postId));
        if (trimmedContent == null && existingMedia.isEmpty()) {
            throw new BadRequestException("Post must contain text or at least one image");
        }
        post.setContent(trimmedContent);
        post.setVisibility(request.visibility() != null ? request.visibility() : post.getVisibility());
        return postRepository.save(post);
    }

    @Transactional
    public void deletePost(UUID actorId, UUID postId) {
        Post post = postAccessService.loadOwnedPost(actorId, postId);
        post.setDeleted(true);
        postRepository.save(post);
    }

    @Transactional(readOnly = true)
    public Page<Post> findFeedPosts(UUID viewerId, boolean friendsOnlyScope, int page, int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));

        Set<UUID> selfAndFriends = new LinkedHashSet<>();
        selfAndFriends.add(viewerId);
        for (UUID friendId : relationshipAccessLookup.listFriendIds(viewerId)) {
            if (!relationshipAccessLookup.isBlockedEitherWay(viewerId, friendId)) {
                selfAndFriends.add(friendId);
            }
        }

        return postRepository.findVisibleFeedPosts(
            viewerId,
            selfAndFriends,
            friendsOnlyScope,
            PageRequest.of(clampedPage, clampedSize)
        );
    }

    @Transactional(readOnly = true)
    public Page<Post> findUserPosts(UUID viewerId, UUID targetUserId, int page, int size) {
        int clampedPage = Math.max(0, page);
        int clampedSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        PageRequest pageable = PageRequest.of(clampedPage, clampedSize);

        User target = userRepository.findById(targetUserId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User not found"));

        if (viewerId.equals(target.getId())) {
            return postRepository.findByAuthorIdAndDeletedFalseOrderByCreatedAtDesc(targetUserId, pageable);
        }
        if (relationshipAccessLookup.isBlockedEitherWay(viewerId, targetUserId)) {
            throw new NotFoundException("User not found");
        }

        PrivacySettings privacy = privacyRepository.findById(targetUserId).orElse(null);
        ProfileVisibility visibility = privacy != null ? privacy.getProfileVisibility() : ProfileVisibility.PUBLIC_NEARBY;
        boolean areFriends = relationshipAccessLookup.areFriends(viewerId, targetUserId);

        if (visibility == ProfileVisibility.PRIVATE) {
            throw new ForbiddenException("This user's posts are private");
        }
        if (visibility == ProfileVisibility.FRIENDS_ONLY && !areFriends) {
            throw new ForbiddenException("This user's posts are visible to friends only");
        }

        if (areFriends) {
            return postRepository.findByAuthorIdAndDeletedFalseOrderByCreatedAtDesc(targetUserId, pageable);
        }
        return postRepository.findByAuthorIdAndVisibilityAndDeletedFalseOrderByCreatedAtDesc(
            targetUserId,
            PostVisibility.PUBLIC,
            pageable
        );
    }

    @Transactional(readOnly = true)
    public Map<UUID, List<PostMediaItem>> findMediaByPostIds(Collection<UUID> postIds) {
        if (postIds == null || postIds.isEmpty()) {
            return Map.of();
        }
        return postMediaRepository.findByPostIdInOrderBySortOrderAsc(postIds).stream()
            .collect(Collectors.groupingBy(
                PostMedia::getPostId,
                Collectors.mapping(
                    m -> new PostMediaItem(
                        m.getId(),
                        m.getObjectKey(),
                        mediaStorageService.resolveMediaUrl(m.getObjectKey()),
                        m.getMediaType(),
                        m.getSortOrder()
                    ),
                    Collectors.toList()
                )
            ));
    }

    private User findActiveUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new NotFoundException("User account not found"));
    }

    private List<String> sanitizeMediaKeys(UUID authorId, List<String> rawKeys) {
        if (rawKeys == null || rawKeys.isEmpty()) {
            return List.of();
        }
        String requiredPrefix = "post-" + authorId + "-";
        List<String> clean = new ArrayList<>();
        for (String key : rawKeys) {
            if (key == null || key.isBlank()) {
                continue;
            }
            String trimmed = key.trim();
            if (!SAFE_KEY_PATTERN.matcher(trimmed).matches() || !trimmed.startsWith(requiredPrefix)) {
                throw new BadRequestException("Invalid post media key");
            }
            if (!clean.contains(trimmed)) {
                clean.add(trimmed);
            }
        }
        if (clean.size() > 4) {
            throw new BadRequestException("Maximum 4 images allowed per post");
        }
        return clean;
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
