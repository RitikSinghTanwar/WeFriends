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
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
public class LocalMediaStorageService implements MediaStorageService {

    private static final Pattern SAFE_KEY_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]+$");
    private static final int MAX_DIMENSION = 6000;
    private static final long DEFAULT_MAX_POST_MEDIA_BYTES = 10 * 1024 * 1024L;

    private final Path rootDir;
    private final long maxProfilePhotoBytes;
    private final StoredMediaRepository storedMediaRepository;

    @Autowired
    public LocalMediaStorageService(
        StorageProperties storageProperties,
        StoredMediaRepository storedMediaRepository
    ) {
        String configuredDir = storageProperties.localDir() != null && !storageProperties.localDir().isBlank()
            ? storageProperties.localDir()
            : "../infrastructure/docker/data/media";
        this.rootDir = Path.of(configuredDir).toAbsolutePath().normalize();
        this.maxProfilePhotoBytes = storageProperties.maxProfilePhotoBytes() > 0
            ? storageProperties.maxProfilePhotoBytes()
            : 5 * 1024 * 1024L;
        this.storedMediaRepository = storedMediaRepository;
    }

    @Override
    public String storeProfilePhoto(UUID userId, MultipartFile file) {
        return storeSanitizedImage("avatar-", file, maxProfilePhotoBytes, "Profile photo", 400);
    }

    @Override
    public String storePostMedia(UUID userId, MultipartFile file) {
        long limit = Math.max(maxProfilePhotoBytes, DEFAULT_MAX_POST_MEDIA_BYTES);
        return storeSanitizedImage("post-" + userId + "-", file, limit, "Post image", 0);
    }

    @Override
    public StoredAttachment storeChatAttachment(UUID userId, MultipartFile file, boolean imageOnly) {
        MediaAttachmentHelper.PreparedAttachment prepared =
            MediaAttachmentHelper.prepareChatAttachment(userId, file, imageOnly);
        String objectKey = prepared.objectKey();
        MediaType mediaType = prepared.mediaType();
        byte[] bytes = prepared.bytes();
        if (storedMediaRepository != null) {
            StoredMediaEntity entity = new StoredMediaEntity();
            entity.setObjectKey(objectKey);
            entity.setContentType(mediaType.toString());
            entity.setData(bytes);
            storedMediaRepository.save(entity);
        }
        try {
            Files.createDirectories(rootDir);
            Path targetPath = resolveSafePath(objectKey);
            Files.write(targetPath, bytes);
        } catch (IOException ex) {
            if (storedMediaRepository == null) {
                throw new IllegalStateException("Failed to store chat attachment", ex);
            }
        }
        return new StoredAttachment(
            objectKey,
            prepared.fileName(),
            mediaType.toString(),
            bytes.length
        );
    }

    @Override
    public void deleteMedia(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) return;
        if (storedMediaRepository != null) {
            storedMediaRepository.deleteById(objectKey);
        }
        try {
            Files.deleteIfExists(resolveSafePath(objectKey));
        } catch (IOException ex) {
            // best-effort
        }
    }

    private String storeSanitizedImage(String prefix, MultipartFile file, long maxBytes, String label, int resizeTo) {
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

        String targetFormat = detectSupportedImageFormat(rawBytes);
        byte[] sanitizedBytes = reencodeWithoutMetadata(rawBytes, targetFormat, resizeTo);

        String objectKey = prefix + UUID.randomUUID() + "." + targetFormat;
        MediaType mediaType = "png".equals(targetFormat) ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
        if (storedMediaRepository != null) {
            StoredMediaEntity entity = new StoredMediaEntity();
            entity.setObjectKey(objectKey);
            entity.setContentType(mediaType.toString());
            entity.setData(sanitizedBytes);
            storedMediaRepository.save(entity);
        }
        try {
            Files.createDirectories(rootDir);
            Path targetPath = resolveSafePath(objectKey);
            Files.write(targetPath, sanitizedBytes);
            return objectKey;
        } catch (IOException ex) {
            if (storedMediaRepository != null) {
                return objectKey;
            }
            throw new IllegalStateException("Failed to store sanitized image", ex);
        }
    }

    @Override
    public StoredMedia loadMedia(String objectKey) {
        Path path = resolveSafePath(objectKey);
        MediaType defaultType = MediaAttachmentHelper.resolveMediaType(objectKey);
        if (Files.exists(path) && Files.isRegularFile(path)) {
            return new StoredMedia(new FileSystemResource(path), defaultType);
        }
        if (storedMediaRepository != null) {
            StoredMediaEntity entity = storedMediaRepository.findById(objectKey)
                .orElseThrow(() -> new NotFoundException("Media file not found"));
            MediaType mediaType = MediaType.parseMediaType(entity.getContentType());
            return new StoredMedia(new ByteArrayResource(entity.getData()), mediaType);
        }
        throw new NotFoundException("Media file not found");
    }

    @Override
    public String resolveMediaUrl(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) {
            return null;
        }
        if (MediaStorageService.isToonAvatarKey(objectKey)) {
            return objectKey;
        }
        return "/api/v1/media/" + objectKey;
    }

    private String detectSupportedImageFormat(byte[] bytes) {
        if (bytes.length >= 8
            && (bytes[0] & 0xFF) == 0x89
            && bytes[1] == 0x50
            && bytes[2] == 0x4E
            && bytes[3] == 0x47
            && bytes[4] == 0x0D
            && bytes[5] == 0x0A
            && bytes[6] == 0x1A
            && bytes[7] == 0x0A) {
            return "png";
        }
        if (bytes.length >= 3
            && (bytes[0] & 0xFF) == 0xFF
            && (bytes[1] & 0xFF) == 0xD8
            && (bytes[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        throw new BadRequestException("Unsupported image format. Please upload a valid PNG or JPEG image.");
    }

    private byte[] reencodeWithoutMetadata(byte[] rawBytes, String format, int resizeTo) {
        try {
            BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (decoded == null
                || decoded.getWidth() <= 0
                || decoded.getHeight() <= 0
                || decoded.getWidth() > MAX_DIMENSION
                || decoded.getHeight() > MAX_DIMENSION) {
                throw new BadRequestException("Invalid or oversized image dimensions");
            }

            // Resize to square if requested (crop center, then scale)
            if (resizeTo > 0) {
                int srcW = decoded.getWidth();
                int srcH = decoded.getHeight();
                int cropSize = Math.min(srcW, srcH);
                int cropX = (srcW - cropSize) / 2;
                int cropY = (srcH - cropSize) / 2;
                BufferedImage cropped = decoded.getSubimage(cropX, cropY, cropSize, cropSize);
                BufferedImage resized = new BufferedImage(resizeTo, resizeTo, BufferedImage.TYPE_INT_RGB);
                Graphics2D rg = resized.createGraphics();
                try {
                    rg.setColor(Color.WHITE);
                    rg.fillRect(0, 0, resizeTo, resizeTo);
                    rg.drawImage(cropped, 0, 0, resizeTo, resizeTo, null);
                } finally {
                    rg.dispose();
                }
                decoded = resized;
                format = "jpg"; // always JPEG for resized avatars
            }

            int imageType = "png".equals(format) ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
            BufferedImage cleanImage = new BufferedImage(decoded.getWidth(), decoded.getHeight(), imageType);
            Graphics2D graphics = cleanImage.createGraphics();
            try {
                if (!"png".equals(format)) {
                    graphics.setColor(Color.WHITE);
                    graphics.fillRect(0, 0, decoded.getWidth(), decoded.getHeight());
                }
                graphics.drawImage(decoded, 0, 0, null);
            } finally {
                graphics.dispose();
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            String writerFormat = "png".equals(format) ? "png" : "jpeg";
            if (!ImageIO.write(cleanImage, writerFormat, out)) {
                throw new BadRequestException("Could not encode sanitized image");
            }
            return out.toByteArray();
        } catch (IOException ex) {
            throw new BadRequestException("Corrupt or unreadable image file");
        }
    }

    private Path resolveSafePath(String objectKey) {
        if (objectKey == null || !SAFE_KEY_PATTERN.matcher(objectKey).matches()) {
            throw new BadRequestException("Invalid media key");
        }
        Path resolved = rootDir.resolve(objectKey).normalize();
        if (!resolved.startsWith(rootDir)) {
            throw new BadRequestException("Invalid media path");
        }
        return resolved;
    }
}

