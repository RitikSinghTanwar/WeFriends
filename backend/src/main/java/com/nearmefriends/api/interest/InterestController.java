package com.nearmefriends.api.interest;

import com.nearmefriends.api.interest.InterestDtos.InterestDto;
import com.nearmefriends.api.interest.InterestDtos.UpdateUserInterestsRequest;
import com.nearmefriends.api.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("!dev-no-db")
@RequestMapping("/api/v1")
public class InterestController {

    private final InterestService interestService;

    public InterestController(InterestService interestService) {
        this.interestService = interestService;
    }

    @GetMapping("/interests")
    public List<InterestDto> listInterests() {
        return interestService.listActiveInterests();
    }

    @GetMapping("/users/me/interests")
    public List<InterestDto> getMyInterests(@AuthenticationPrincipal AuthenticatedUser principal) {
        return interestService.getUserInterests(principal.userId());
    }

    @PutMapping("/users/me/interests")
    public List<InterestDto> updateMyInterests(
        @AuthenticationPrincipal AuthenticatedUser principal,
        @Valid @RequestBody UpdateUserInterestsRequest request
    ) {
        return interestService.replaceUserInterests(principal.userId(), request.interestIds());
    }
}

