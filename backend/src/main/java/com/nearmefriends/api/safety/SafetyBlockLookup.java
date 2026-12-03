package com.nearmefriends.api.safety;

import com.nearmefriends.api.profile.BlockLookup;
import java.util.UUID;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Primary
@Profile("!dev-no-db")
public class SafetyBlockLookup implements BlockLookup {

    private final UserBlockRepository userBlockRepository;

    public SafetyBlockLookup(UserBlockRepository userBlockRepository) {
        this.userBlockRepository = userBlockRepository;
    }

    @Override
    public boolean isBlockedEitherWay(UUID userA, UUID userB) {
        return userBlockRepository.existsBlockBetween(userA, userB);
    }
}
