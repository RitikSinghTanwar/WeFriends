package com.nearmefriends.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.storage")
public record StorageProperties(
    String localDir,
    long maxProfilePhotoBytes,
    // S3-compatible storage (Backblaze B2, Cloudflare R2, AWS S3)
    String s3Endpoint,
    String s3Region,
    String s3AccessKey,
    String s3SecretKey,
    String s3Bucket,
    String s3PublicBaseUrl
) {
}
