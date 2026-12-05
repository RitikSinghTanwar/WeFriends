package com.nearmefriends.api.user;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmailIgnoreCase(String email);

    /** Returns ALL active accounts registered to this email (multiple accounts per email allowed). */
    List<User> findAllByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    Optional<User> findByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCase(String username);

    long countByStatus(UserStatus status);

    @Query("""
        SELECT u FROM User u
        WHERE (:status IS NULL OR u.status = :status)
          AND (
            :query IS NULL
            OR :query = ''
            OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :query, '%'))
            OR LOWER(u.email) LIKE LOWER(CONCAT('%', :query, '%'))
            OR LOWER(u.username) LIKE LOWER(CONCAT('%', :query, '%'))
            OR LOWER(COALESCE(u.city, '')) LIKE LOWER(CONCAT('%', :query, '%'))
          )
        ORDER BY u.createdAt DESC
        """)
    Page<User> searchAdminUsers(
        @Param("query") String query,
        @Param("status") UserStatus status,
        Pageable pageable
    );
}

