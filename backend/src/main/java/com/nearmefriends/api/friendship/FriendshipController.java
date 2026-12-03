package com.nearmefriends.api.friendship;

import com.nearmefriends.api.friendship.FriendshipDtos.FriendRequestView;
import com.nearmefriends.api.friendship.FriendshipDtos.FriendSummary;
import com.nearmefriends.api.friendship.FriendshipDtos.RelationshipStatusResponse;
import com.nearmefriends.api.friendship.FriendshipDtos.SendFriendRequest;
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
@RequestMapping("/api/v1")
public class FriendshipController {

    private final FriendshipService friendshipService;

    public FriendshipController(FriendshipService friendshipService) {
        this.friendshipService = friendshipService;
    }

    @GetMapping("/friends")
    public List<FriendSummary> listFriends(@AuthenticationPrincipal AuthenticatedUser principal) {
        return friendshipService.listFriends(principal.userId());
    }

    @DeleteMapping("/friends/{friendUserId}")
    public ResponseEntity<Void> removeFriend(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID friendUserId
    ) {
        friendshipService.removeFriend(principal.userId(), friendUserId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/friends/mutual/{targetUserId}")
    public List<FriendSummary> listMutualFriends(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID targetUserId
    ) {
        return friendshipService.listMutualFriends(principal.userId(), targetUserId);
    }

    @GetMapping("/friends/status/{targetUserId}")
    public RelationshipStatusResponse getRelationshipStatus(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID targetUserId
    ) {
        return friendshipService.getRelationshipStatus(principal.userId(), targetUserId);
    }

    @PostMapping("/friend-requests")
    public ResponseEntity<FriendRequestView> sendRequest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody SendFriendRequest request
    ) {
        FriendRequestView view = friendshipService.sendRequest(principal.userId(), request.targetUserId());
        return ResponseEntity.status(HttpStatus.CREATED).body(view);
    }

    @GetMapping("/friend-requests/received")
    public List<FriendRequestView> listReceivedRequests(@AuthenticationPrincipal AuthenticatedUser principal) {
        return friendshipService.listReceivedRequests(principal.userId());
    }

    @GetMapping("/friend-requests/sent")
    public List<FriendRequestView> listSentRequests(@AuthenticationPrincipal AuthenticatedUser principal) {
        return friendshipService.listSentRequests(principal.userId());
    }

    @PostMapping("/friend-requests/{requestId}/accept")
    public FriendRequestView acceptRequest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID requestId
    ) {
        return friendshipService.acceptRequest(principal.userId(), requestId);
    }

    @PostMapping("/friend-requests/{requestId}/reject")
    public FriendRequestView rejectRequest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID requestId
    ) {
        return friendshipService.rejectRequest(principal.userId(), requestId);
    }

    @DeleteMapping("/friend-requests/{requestId}")
    public ResponseEntity<Void> cancelRequest(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @PathVariable UUID requestId
    ) {
        friendshipService.cancelRequest(principal.userId(), requestId);
        return ResponseEntity.noContent().build();
    }
}
