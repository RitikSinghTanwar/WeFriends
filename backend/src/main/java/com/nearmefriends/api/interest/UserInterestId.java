package com.nearmefriends.api.interest;

import java.io.Serializable;
import java.util.UUID;

public record UserInterestId(UUID userId, UUID interestId) implements Serializable {
}

