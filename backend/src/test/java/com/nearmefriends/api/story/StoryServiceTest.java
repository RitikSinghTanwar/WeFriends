package com.nearmefriends.api.story;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.profile.PrivacySettings;
import com.nearmefriends.api.profile.PrivacySettingsRepository;
import com.nearmefriends.api.profile.RelationshipAccessLookup;
import com.nearmefriends.api.profile.UserProfile;
import com.nearmefriends.api.profile.UserProfileRepository;
import com.nearmefriends.api.storage.MediaStorageService;
import com.nearmefriends.api.story.StoryDtos.CreateStoryRequest;
import com.nearmefriends.api.user.User;
import com.nearmefriends.api.user.UserRepository;
import com.nearmefriends.api.user.UserStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class StoryServiceTest {

    @Mock
    private StoryRepository storyRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserProfileRepository profileRepository;
    @Mock
    private PrivacySettingsRepository privacyRepository;
    @Mock
    private RelationshipAccessLookup relationshipAccessLookup;
    @Mock
    private MediaStorageService mediaStorageService;
    @Mock
    private StoryReactionRepository storyReactionRepository;

    private StoryService storyService;

    @BeforeEach
    void setUp() {
        storyService = new StoryService(
            storyRepository,
            userRepository,
            profileRepository,
            privacyRepository,
            relationshipAccessLookup,
            mediaStorageService,
            storyReactionRepository
        );
    }

    @Test
    void createStorySets24HourExpiry() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser(userId, "Ritik")));
        when(storyRepository.countByAuthorIdAndExpiresAtAfter(any(), any())).thenReturn(0L);
        when(storyRepository.save(any(Story.class))).thenAnswer(inv -> {
            Story s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });

        var item = storyService.createStory(userId, new CreateStoryRequest(null, "Coffee at 5?", "#111111"));
        assertEquals("Coffee at 5?", item.caption());
        long hours = ChronoUnit.HOURS.between(item.createdAt(), item.expiresAt());
        assertEquals(24, hours);
        assertTrue(item.isOwner());
    }

    @Test
    void rejectsEmptyStoryWithoutImageOrCaption() {
        UUID userId = UUID.randomUUID();
        when(userRepository.findById(userId)).thenReturn(Optional.of(activeUser(userId, "Ritik")));

        assertThrows(
            BadRequestException.class,
            () -> storyService.createStory(userId, new CreateStoryRequest(null, "   ", null))
        );
    }

    @Test
    void deleteStoryAllowsOwnerAndCleansMedia() {
        UUID ownerId = UUID.randomUUID();
        UUID storyId = UUID.randomUUID();
        Story story = new Story();
        story.setId(storyId);
        story.setAuthorId(ownerId);
        story.setMediaKey("post-" + ownerId + "-img.jpg");

        when(userRepository.findById(ownerId)).thenReturn(Optional.of(activeUser(ownerId, "Ritik")));
        when(storyRepository.findById(storyId)).thenReturn(Optional.of(story));

        storyService.deleteStory(ownerId, storyId);
        verify(storyRepository).delete(story);
        verify(mediaStorageService).deleteMedia("post-" + ownerId + "-img.jpg");
    }

    @Test
    void deleteStoryRejectsNonOwner() {
        UUID ownerId = UUID.randomUUID();
        UUID otherId = UUID.randomUUID();
        UUID storyId = UUID.randomUUID();
        Story story = new Story();
        story.setId(storyId);
        story.setAuthorId(ownerId);

        when(userRepository.findById(otherId)).thenReturn(Optional.of(activeUser(otherId, "Other")));
        when(storyRepository.findById(storyId)).thenReturn(Optional.of(story));

        assertThrows(ForbiddenException.class, () -> storyService.deleteStory(otherId, storyId));
        verify(storyRepository, never()).delete(any());
    }

    @Test
    void listActiveStoryTraysExcludesBlockedUsersAndPlacesMineFirst() {
        UUID viewerId = UUID.randomUUID();
        UUID friendId = UUID.randomUUID();
        UUID blockedId = UUID.randomUUID();

        when(userRepository.findById(viewerId)).thenReturn(Optional.of(activeUser(viewerId, "Viewer")));

        Story friendStory = makeStory(friendId, "Hi!", Instant.now().minus(10, ChronoUnit.MINUTES));
        Story blockedStory = makeStory(blockedId, "Blocked", Instant.now().minus(5, ChronoUnit.MINUTES));
        Story myStory = makeStory(viewerId, "My story", Instant.now().minus(20, ChronoUnit.MINUTES));

        when(storyRepository.findAllByExpiresAtAfterOrderByCreatedAtAsc(any()))
            .thenReturn(List.of(myStory, friendStory, blockedStory));
        when(relationshipAccessLookup.listFriendIds(viewerId)).thenReturn(Set.of(friendId));
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, friendId)).thenReturn(false);
        when(relationshipAccessLookup.isBlockedEitherWay(viewerId, blockedId)).thenReturn(true);

        when(userRepository.findAllById(any())).thenReturn(List.of(
            activeUser(viewerId, "Viewer"),
            activeUser(friendId, "Friend"),
            activeUser(blockedId, "Blocked")
        ));
        when(profileRepository.findAllById(any())).thenReturn(List.of(
            profile(viewerId, "Viewer"),
            profile(friendId, "Friend"),
            profile(blockedId, "Blocked")
        ));
        PrivacySettings ps1 = new PrivacySettings();
        ps1.setUserId(viewerId);
        PrivacySettings ps2 = new PrivacySettings();
        ps2.setUserId(friendId);
        PrivacySettings ps3 = new PrivacySettings();
        ps3.setUserId(blockedId);
        when(privacyRepository.findAllById(any())).thenReturn(List.of(ps1, ps2, ps3));

        var trays = storyService.listActiveStoryTrays(viewerId);
        assertEquals(2, trays.size());
        assertEquals(viewerId, trays.get(0).userId());
        assertTrue(trays.get(0).isMine());
        assertEquals(friendId, trays.get(1).userId());
    }

    @Test
    void toggleStoryReactionRejectsInvalidEmojiAndSavesValidReaction() {
        UUID viewerId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        UUID storyId = UUID.randomUUID();
        Story story = makeStory(ownerId, "Weekend vibes", Instant.now());
        story.setId(storyId);

        when(userRepository.findById(viewerId)).thenReturn(Optional.of(activeUser(viewerId, "Viewer")));
        assertThrows(
            BadRequestException.class,
            () -> storyService.toggleStoryReaction(viewerId, storyId, "invalid")
        );

        when(storyRepository.findById(storyId)).thenReturn(Optional.of(story));
        when(relationshipAccessLookup.listFriendIds(viewerId)).thenReturn(Set.of(ownerId));
        when(storyReactionRepository.findById(new StoryReactionId(storyId, viewerId))).thenReturn(Optional.empty());
        StoryReaction saved = new StoryReaction();
        saved.setId(new StoryReactionId(storyId, viewerId));
        saved.setEmoji("❤️");
        when(storyReactionRepository.findByIdStoryIdIn(List.of(storyId))).thenReturn(List.of(saved));

        var result = storyService.toggleStoryReaction(viewerId, storyId, "❤️");
        verify(storyReactionRepository).save(any(StoryReaction.class));
        assertEquals(1, result.reactions().size());
        assertEquals("❤️", result.reactions().get(0).emoji());
        assertEquals(1L, result.reactions().get(0).count());
        assertTrue(result.reactions().get(0).reactedByViewer());
    }

    private Story makeStory(UUID authorId, String caption, Instant created) {
        Story s = new Story();
        s.setId(UUID.randomUUID());
        s.setAuthorId(authorId);
        s.setCaption(caption);
        s.setCreatedAt(created);
        s.setExpiresAt(created.plus(24, ChronoUnit.HOURS));
        return s;
    }

    private UserProfile profile(UUID userId, String name) {
        UserProfile p = new UserProfile();
        p.setUserId(userId);
        p.setDisplayName(name);
        return p;
    }

    private User activeUser(UUID id, String name) {
        User u = new User();
        u.setId(id);
        u.setFullName(name);
        u.setEmail(name.toLowerCase() + "@example.com");
        u.setCity("Chennai");
        u.setPasswordHash("pw");
        u.setDateOfBirth(LocalDate.now().minusYears(24));
        u.setStatus(UserStatus.ACTIVE);
        return u;
    }
}
