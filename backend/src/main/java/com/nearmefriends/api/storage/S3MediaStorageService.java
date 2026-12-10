package com.nearmefriends.api.storage;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.common.ApiExceptions.NotFoundException;
import com.nearmefriends.api.config.StorageProperties;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

/**
 * S3-compatible media storage service for Backblaze B2 (or any S3-compatible provider).
 * Activated when app.storage.s3-endpoint, s3-access-key, and s3-bucket are all configured.
 */
public class S3MediaStorageService implements MediaStorageService {

    private static final Logger log = LoggerFactory.getLogger(S3MediaStorageService.class);
    private static final int MAX_DIMENSION = 6000;
    private static final long DEFAULT_MAX_POST_MEDIA_BYTES = 10 * 1024 * 1024L;

    private final S3Client s3;
    private final String bucket;
    private final String publicBaseUrl;
    private final long maxProfilePhotoBytes;

    public S3MediaStorageService(StorageProperties props) {
        this.bucket = props.s3Bucket();
        this.maxProfilePhotoBytes = props.maxProfilePhotoBytes() > 0
            ? props.maxProfilePhotoBytes()
            : 5 * 1024 * 1024L;

        // Build public base URL for serving media
        // For Backblaze B2: https://f005.backblazeb2.com/file/<bucket>
        // Falls back to constructing from endpoint if not explicitly set
        if (props.s3PublicBaseUrl() != null && !props.s3PublicBaseUrl().isBlank()) {
            this.publicBaseUrl = props.s3PublicBaseUrl().replaceAll("/$", "");
        } else {
            // Derive from endpoint: https://s3.us-east-005.backblazeb2.com -> use as base
            this.publicBaseUrl = props.s3Endpoint().replaceAll("/$", "") + "/" + bucket;
        }

        String region = (props.s3Region() != null && !props.s3Region().isBlank())
            ? props.s3Region()
            : "us-east-005";

        this.s3 = S3Client.builder()
            .endpointOverride(URI.create(props.s3Endpoint()))
            .region(Region.of(region))
            .credentialsProvider(StaticCredentialsProvider.create(
                AwsBasicCredentials.create(props.s3AccessKey(), props.s3SecretKey())
            ))
            .forcePathStyle(true) // required for Backblaze B2
            .build();

        log.info("[Storage] Using S3-compatible storage: endpoint={} bucket={}", props.s3Endpoint(), bucket);
    }

    @Override
    public String storeProfilePhoto(UUID userId, MultipartFile file) {
        return store("avatar-", file, maxProfilePhotoBytes, "Profile photo", 400);
    }

    @Override
    public String storePostMedia(UUID userId, MultipartFile file) {
        long limit = Math.max(maxProfilePhotoBytes, DEFAULT_MAX_POST_MEDIA_BYTES);
        return store("post-" + userId + "-", file, limit, "Post image", 0);
    }

    @Override
    public StoredAttachment storeChatAttachment(UUID userId, MultipartFile file, boolean imageOnly) {
        MediaAttachmentHelper.PreparedAttachment prepared =
            MediaAttachmentHelper.prepareChatAttachment(userId, file, imageOnly);
        String objectKey = prepared.objectKey();
        byte[] bytes = prepared.bytes();
        MediaType mediaType = prepared.mediaType();
        try {
            s3.putObject(
                PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .contentType(mediaType.toString())
                    .contentLength((long) bytes.length)
                    .build(),
                RequestBody.fromBytes(bytes)
            );
            return new StoredAttachment(
                objectKey,
                prepared.fileName(),
                mediaType.toString(),
                bytes.length
            );
        } catch (Exception ex) {
            log.error("[Storage] Failed to upload chat attachment key={}: {}", objectKey, ex.getMessage());
            throw new IllegalStateException("Failed to store chat attachment: " + ex.getMessage(), ex);
        }
    }

    @Override
    public void deleteMedia(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) return;
        try {
            s3.deleteObject(DeleteObjectRequest.builder()
                .bucket(bucket)
                .key(objectKey)
                .build());
        } catch (Exception ex) {
            log.warn("[Storage] Could not delete object key={}: {}", objectKey, ex.getMessage());
        }
    }

    @Override
    public StoredMedia loadMedia(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) {
            throw new NotFoundException("Media file not found");
        }
        try {
            byte[] bytes = s3.getObjectAsBytes(GetObjectRequest.builder()
                .bucket(bucket)
                .key(objectKey)
                .build()).asByteArray();
            MediaType mediaType = MediaAttachmentHelper.resolveMediaType(objectKey);
            return new StoredMedia(new ByteArrayResource(bytes), mediaType);
        } catch (Exception ex) {
            throw new NotFoundException("Media file not found: " + objectKey);
        }
    }

    @Override
    public String resolveMediaUrl(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) return null;
        if (MediaStorageService.isToonAvatarKey(objectKey)) return objectKey;
        // Return a URL that goes through our backend proxy
        return "/api/v1/media/" + objectKey;
    }

    // ── private helpers ───────────────────────────────────────────────────────

    private String store(String prefix, MultipartFile file, long maxBytes, String label, int resizeTo) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException(label + " file is required");
        }
        if (file.getSize() > maxBytes) {
            long mb = Math.max(1, maxBytes / (1024 * 1024));
            throw new BadRequestException(label + " exceeds maximum allowed size of " + mb + " MB");
        }

        byte[] rawBytes;
        try {
            rawBytes = file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Could not read uploaded image");
        }

        String format = detectFormat(rawBytes);
        byte[] sanitized = reencode(rawBytes, format, resizeTo);
        String objectKey = prefix + UUID.randomUUID() + "." + (resizeTo > 0 ? "jpg" : format);
        String contentType = objectKey.endsWith(".png") ? "image/png" : "image/jpeg";

        try {
            s3.putObject(
                PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .contentType(contentType)
                    .contentLength((long) sanitized.length)
                    .build(),
                RequestBody.fromBytes(sanitized)
            );
            log.debug("[Storage] Uploaded object key={} size={}KB", objectKey, sanitized.length / 1024);
            return objectKey;
        } catch (Exception ex) {
            log.error("[Storage] Failed to upload object key={}: {}", objectKey, ex.getMessage());
            throw new IllegalStateException("Failed to store media: " + ex.getMessage(), ex);
        }
    }

    private String detectFormat(byte[] bytes) {
        if (bytes.length >= 8
            && (bytes[0] & 0xFF) == 0x89 && bytes[1] == 0x50
            && bytes[2] == 0x4E && bytes[3] == 0x47) {
            return "png";
        }
        if (bytes.length >= 3
            && (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8
            && (bytes[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        throw new BadRequestException("Unsupported image format. Please upload a PNG or JPEG.");
    }

    private byte[] reencode(byte[] rawBytes, String format, int resizeTo) {
        try {
            BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0
                || decoded.getWidth() > MAX_DIMENSION || decoded.getHeight() > MAX_DIMENSION) {
                throw new BadRequestException("Invalid or oversized image dimensions");
            }

            if (resizeTo > 0) {
                int srcW = decoded.getWidth();
                int srcH = decoded.getHeight();
                int cropSize = Math.min(srcW, srcH);
                BufferedImage cropped = decoded.getSubimage(
                    (srcW - cropSize) / 2, (srcH - cropSize) / 2, cropSize, cropSize);
                BufferedImage resized = new BufferedImage(resizeTo, resizeTo, BufferedImage.TYPE_INT_RGB);
                Graphics2D g = resized.createGraphics();
                try {
                    g.setColor(Color.WHITE);
                    g.fillRect(0, 0, resizeTo, resizeTo);
                    g.drawImage(cropped, 0, 0, resizeTo, resizeTo, null);
                } finally {
                    g.dispose();
                }
                decoded = resized;
                format = "jpg";
            }

            int imageType = "png".equals(format) ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
            BufferedImage clean = new BufferedImage(decoded.getWidth(), decoded.getHeight(), imageType);
            Graphics2D g = clean.createGraphics();
            try {
                if (!"png".equals(format)) {
                    g.setColor(Color.WHITE);
                    g.fillRect(0, 0, decoded.getWidth(), decoded.getHeight());
                }
                g.drawImage(decoded, 0, 0, null);
            } finally {
                g.dispose();
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            String writerFormat = "png".equals(format) ? "png" : "jpeg";
            if (!ImageIO.write(clean, writerFormat, out)) {
                throw new BadRequestException("Could not encode image");
            }
            return out.toByteArray();
        } catch (IOException ex) {
            throw new BadRequestException("Corrupt or unreadable image file");
        }
    }
}
