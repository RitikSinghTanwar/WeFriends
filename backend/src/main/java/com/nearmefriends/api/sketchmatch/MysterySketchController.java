package com.nearmefriends.api.sketchmatch;

import com.nearmefriends.api.security.AuthenticatedUser;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.AppendStrokeRequest;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.CurrentSketchResponse;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.JoinSketchQueueRequest;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.MysterySketchView;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.VoteRevealRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/sketch-matches")
public class MysterySketchController {

    private final MysterySketchService sketchService;

    public MysterySketchController(MysterySketchService sketchService) {
        this.sketchService = sketchService;
    }

    @GetMapping("/current")
    public CurrentSketchResponse getCurrentSession(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return new CurrentSketchResponse(sketchService.getCurrentSession(principal.userId()));
    }

    @GetMapping("/{sessionId}")
    public MysterySketchView getSession(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID sessionId
    ) {
        return sketchService.getSession(principal.userId(), sessionId);
    }

    @PostMapping("/queue")
    public MysterySketchView joinOrStartSession(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestBody(required = false) JoinSketchQueueRequest request
    ) {
        Integer radiusKm = request != null ? request.radiusKm() : 25;
        return sketchService.joinOrStartSession(principal.userId(), radiusKm);
    }

    @PostMapping("/{sessionId}/stroke")
    public MysterySketchView appendStroke(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID sessionId,
        @Valid @RequestBody AppendStrokeRequest request
    ) {
        return sketchService.appendStroke(principal.userId(), sessionId, request.strokeJson());
    }

    @PostMapping("/{sessionId}/complete-drawing")
    public MysterySketchView completeDrawing(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID sessionId
    ) {
        return sketchService.completeDrawing(principal.userId(), sessionId);
    }

    @PostMapping("/{sessionId}/vote")
    public MysterySketchView voteReveal(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID sessionId,
        @Valid @RequestBody VoteRevealRequest request
    ) {
        return sketchService.voteReveal(principal.userId(), sessionId, Boolean.TRUE.equals(request.reveal()));
    }

    @PostMapping("/{sessionId}/leave")
    public ResponseEntity<Void> leaveOrCancel(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID sessionId
    ) {
        sketchService.leaveOrCancelSession(principal.userId(), sessionId);
        return ResponseEntity.noContent().build();
    }
}
