package com.nearmefriends.api.location;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocationSharingPreferenceRepository extends JpaRepository<LocationSharingPreference, UUID> {
}

