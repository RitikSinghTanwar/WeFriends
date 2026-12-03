package com.nearmefriends.api.security;

import java.security.Principal;
import java.util.List;
import java.util.UUID;

public record AuthenticatedUser(
    UUID userId,
    String email,
    List<String> roles
) implements Principal {

    @Override
    public String getName() {
        return userId.toString();
    }
}
