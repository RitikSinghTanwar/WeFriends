package com.nearmefriends.api.story;

import com.nearmefriends.api.security.AuthenticatedUser;
import com.nearmefriends.api.story.StoryDtos.CreateStoryRequest;
import com.nearmefriends.api.story.StoryDtos.StoryItemDto;
import com.nearmefriends.api.story.StoryDtos.StoryReactionRequest;
import com.nearmefriends.api.story.StoryDtos.StoryTrayDto;
import com.nearmefriends.api.story.StoryDtos.UploadedStoryMediaResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/stories")
public class StoryController {

    private final StoryService storyService;

    public StoryController(StoryService storyService) {
        this.storyService = storyService;
    }

    @GetMapping
    public List<StoryTrayDto> listActiveStories(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return storyService.listActiveStoryTrays(principal.userId());
    }

    @PostMapping(value = "/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UploadedStoryMediaResponse> uploadStoryMedia(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam("file") MultipartFile file
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(storyService.uploadStoryMedia(principal.userId(), file));
    }

    @PostMapping
    public ResponseEntity<StoryItemDto> createStory(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreateStoryRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(storyService.createStory(principal.userId(), request));
    }

    @PostMapping("/{storyId}/reactions")
    public StoryItemDto toggleStoryReaction(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID storyId,
        @Valid @RequestBody StoryReactionRequest request
    ) {
        return storyService.toggleStoryReaction(principal.userId(), storyId, request.emoji());
    }

    @DeleteMapping("/{storyId}")
    public ResponseEntity<Void> deleteStory(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID storyId
    ) {
        storyService.deleteStory(principal.userId(), storyId);
        return ResponseEntity.noContent().build();
    }
}
