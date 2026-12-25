package com.nearmefriends.api.makeover;

import com.nearmefriends.api.makeover.AvatarMakeoverDtos.ActiveAvatarMakeoverSummary;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.AvatarMakeoverView;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.MyAvatarMakeoversResponse;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.SendAvatarMakeoverRequest;
import com.nearmefriends.api.makeover.AvatarMakeoverDtos.UserActiveMakeoverResponse;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/avatar-makeovers")
public class AvatarMakeoverController {

    private final AvatarMakeoverService makeoverService;

    public AvatarMakeoverController(AvatarMakeoverService makeoverService) {
        this.makeoverService = makeoverService;
    }

    @GetMapping("/me")
    public MyAvatarMakeoversResponse getMyMakeovers(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return makeoverService.getMyMakeovers(principal.userId());
    }

    @GetMapping("/active-map")
    public List<ActiveAvatarMakeoverSummary> listAllActiveMakeovers(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return makeoverService.listAllActiveMakeovers(principal.userId());
    }

    @GetMapping("/users/{userId}")
    public UserActiveMakeoverResponse getUserActiveMakeover(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID userId
    ) {
        return makeoverService.getUserActiveMakeover(principal.userId(), userId);
    }

    @PostMapping("/users/{userId}")
    public ResponseEntity<AvatarMakeoverView> sendMakeover(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID userId,
        @Valid @RequestBody SendAvatarMakeoverRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(makeoverService.sendMakeover(principal.userId(), userId, request.strokesJson()));
    }

    @PostMapping("/{makeoverId}/activate")
    public MyAvatarMakeoversResponse activateMakeover(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID makeoverId
    ) {
        return makeoverService.activateMakeover(principal.userId(), makeoverId);
    }

    @PostMapping("/{makeoverId}/dismiss")
    public MyAvatarMakeoversResponse dismissMakeover(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID makeoverId
    ) {
        return makeoverService.dismissMakeover(principal.userId(), makeoverId);
    }

    @DeleteMapping("/me/active")
    public MyAvatarMakeoversResponse clearActiveMakeover(
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return makeoverService.clearActiveMakeover(principal.userId());
    }
}
