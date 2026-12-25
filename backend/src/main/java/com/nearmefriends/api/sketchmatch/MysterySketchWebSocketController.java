package com.nearmefriends.api.sketchmatch;

import com.nearmefriends.api.chat.ChatDtos.ChatErrorEvent;
import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.ForbiddenException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.security.AuthenticatedUser;
import com.nearmefriends.api.sketchmatch.MysterySketchDtos.AppendStrokeRequest;
import java.security.Principal;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

@Controller
@Profile("!dev-no-db")
public class MysterySketchWebSocketController {

    private final MysterySketchService sketchService;
    private final SimpMessagingTemplate messagingTemplate;

    public MysterySketchWebSocketController(
        MysterySketchService sketchService,
        SimpMessagingTemplate messagingTemplate
    ) {
        this.sketchService = sketchService;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/sketch-matches/{sessionId}/stroke")
    public void handleStroke(
        @DestinationVariable UUID sessionId,
        @Payload AppendStrokeRequest payload,
        Principal principal
    ) {
        UUID userId = requireUserId(principal);
        try {
            if (payload != null && payload.strokeJson() != null) {
                sketchService.appendStroke(userId, sessionId, payload.strokeJson());
            }
        } catch (ForbiddenException | BadRequestException | NotFoundException ex) {
            messagingTemplate.convertAndSendToUser(
                principal.getName(),
                "/queue/errors",
                new ChatErrorEvent(sessionId, "SKETCH_ERROR", ex.getMessage(), Instant.now())
            );
        }
    }

    private UUID requireUserId(Principal principal) {
        if (principal instanceof AuthenticatedUser authUser) {
            return authUser.userId();
        }
        if (principal instanceof Authentication auth && auth.getPrincipal() instanceof AuthenticatedUser authUser) {
            return authUser.userId();
        }
        throw new AccessDeniedException("Unauthenticated WebSocket session");
    }
}
