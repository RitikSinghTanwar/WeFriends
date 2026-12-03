package com.nearmefriends.api.storage;

import org.springframework.data.jpa.repository.JpaRepository;

public interface StoredMediaRepository extends JpaRepository<StoredMediaEntity, String> {
}
