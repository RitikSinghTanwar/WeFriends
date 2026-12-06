package com.nearmefriends.api.storage;

import com.nearmefriends.api.config.StorageProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

/**
 * Selects the active MediaStorageService:
 * 1. S3-compatible (Backblaze B2 / Cloudflare R2 / AWS S3) when S3_ENDPOINT, S3_ACCESS_KEY
 *    and S3_BUCKET are all configured
 * 2. Local filesystem + DB fallback otherwise
 */
@Configuration
public class MediaStorageConfiguration {

    private static final Logger log = LoggerFactory.getLogger(MediaStorageConfiguration.class);

    @Bean
    @Primary
    public MediaStorageService mediaStorageService(
        StorageProperties props,
        StoredMediaRepository storedMediaRepository
    ) {
        boolean s3Configured = props.s3Endpoint() != null && !props.s3Endpoint().isBlank()
            && props.s3AccessKey() != null && !props.s3AccessKey().isBlank()
            && props.s3SecretKey() != null && !props.s3SecretKey().isBlank()
            && props.s3Bucket() != null && !props.s3Bucket().isBlank();

        if (s3Configured) {
            log.info("[Storage] S3-compatible storage active (endpoint={} bucket={})",
                props.s3Endpoint(), props.s3Bucket());
            return new S3MediaStorageService(props);
        }

        log.info("[Storage] Local filesystem storage active (dir={})", props.localDir());
        return new LocalMediaStorageService(props, storedMediaRepository);
    }
}
