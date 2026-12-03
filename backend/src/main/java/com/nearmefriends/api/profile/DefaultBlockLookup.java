package com.nearmefriends.api.profile;

import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class DefaultBlockLookup implements BlockLookup {

    @Override
    public boolean isBlockedEitherWay(UUID userA, UUID userB) {
        return false;
    }
}
