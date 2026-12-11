package com.nearmefriends.api.pins;

import com.nearmefriends.api.pins.ActivityPinDtos.ActivityPinView;
import com.nearmefriends.api.pins.ActivityPinDtos.CreateActivityPinRequest;
import com.nearmefriends.api.pins.ActivityPinDtos.JoinActivityPinResponse;
import com.nearmefriends.api.pins.ActivityPinDtos.UpdateActivityPinRequest;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1/pins")
public class ActivityPinController {

    private final ActivityPinService pinService;

    public ActivityPinController(ActivityPinService pinService) {
        this.pinService = pinService;
    }

    @GetMapping("/nearby")
    public List<ActivityPinView> listNearbyPins(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @RequestParam(defaultValue = "10") int radiusKm
    ) {
        return pinService.listNearbyPins(principal.userId(), radiusKm);
    }

    @PostMapping
    public ResponseEntity<ActivityPinView> createPin(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody CreateActivityPinRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(pinService.createPin(principal.userId(), request));
    }

    @PostMapping("/{pinId}/join")
    public JoinActivityPinResponse joinPin(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID pinId
    ) {
        return pinService.joinPin(principal.userId(), pinId);
    }

    @PutMapping("/{pinId}")
    public ActivityPinView updatePin(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID pinId,
        @Valid @RequestBody UpdateActivityPinRequest request
    ) {
        return pinService.updatePin(principal.userId(), pinId, request);
    }

    @DeleteMapping("/{pinId}")
    public ResponseEntity<Void> deletePin(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID pinId
    ) {
        pinService.deletePin(principal.userId(), pinId);
        return ResponseEntity.noContent().build();
    }
}
