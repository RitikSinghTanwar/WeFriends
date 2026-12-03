package com.nearmefriends.api.location;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "location_sharing_preferences")
public class LocationSharingPreference {

    @Id
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "is_sharing_enabled", nullable = false)
    private boolean sharingEnabled = false;

    @Column(name = "default_radius_km", nullable = false)
    private int defaultRadiusKm = 10;

    @Enumerated(EnumType.STRING)
    @Column(name = "precision_mode", nullable = false, length = 32)
    private LocationPrecisionMode precisionMode = LocationPrecisionMode.APPROXIMATE;

    @Column(name = "ttl_minutes", nullable = false)
    private int ttlMinutes = 60;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() {
        this.updatedAt = Instant.now();
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public boolean isSharingEnabled() {
        return sharingEnabled;
    }

    public void setSharingEnabled(boolean sharingEnabled) {
        this.sharingEnabled = sharingEnabled;
    }

    public int getDefaultRadiusKm() {
        return defaultRadiusKm;
    }

    public void setDefaultRadiusKm(int defaultRadiusKm) {
        this.defaultRadiusKm = defaultRadiusKm;
    }

    public LocationPrecisionMode getPrecisionMode() {
        return precisionMode;
    }

    public void setPrecisionMode(LocationPrecisionMode precisionMode) {
        this.precisionMode = precisionMode;
    }

    public int getTtlMinutes() {
        return ttlMinutes;
    }

    public void setTtlMinutes(int ttlMinutes) {
        this.ttlMinutes = ttlMinutes;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}

