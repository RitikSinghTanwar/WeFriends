package com.nearmefriends.api.interest;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public final class InterestDtos {

    private InterestDtos() {
    }

    public record InterestDto(
        UUID id,
        String slug,
        String name,
        String category,
        String icon
    ) {
        public static InterestDto from(Interest interest) {
            return new InterestDto(
                interest.getId(),
                interest.getSlug(),
                interest.getName(),
                interest.getCategory(),
                interest.getIcon()
            );
        }
    }

    public record AdminInterestDto(
        UUID id,
        String slug,
        String name,
        String category,
        String icon,
        boolean active
    ) {
        public static AdminInterestDto from(Interest interest) {
            return new AdminInterestDto(
                interest.getId(),
                interest.getSlug(),
                interest.getName(),
                interest.getCategory(),
                interest.getIcon(),
                interest.isActive()
            );
        }
    }

    public record UpdateUserInterestsRequest(
        @NotNull(message = "Interest list is required")
        @Size(max = 20, message = "You may select at most 20 interests")
        List<UUID> interestIds
    ) {
    }
}

