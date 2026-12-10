package com.nearmefriends.api.storage;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;

public final class MediaAttachmentHelper {

    public static final long FIVE_MEGABYTES = 5L * 1024L * 1024L;
    private static final int MAX_DIMENSION = 6000;

    private static final Map<String, MediaType> EXTENSION_MEDIA_TYPES = Map.ofEntries(
        Map.entry("png", MediaType.IMAGE_PNG),
        Map.entry("jpg", MediaType.IMAGE_JPEG),
        Map.entry("jpeg", MediaType.IMAGE_JPEG),
        Map.entry("webp", MediaType.parseMediaType("image/webp")),
        Map.entry("pdf", MediaType.APPLICATION_PDF),
        Map.entry("txt", MediaType.TEXT_PLAIN),
        Map.entry("csv", MediaType.parseMediaType("text/csv")),
        Map.entry("json", MediaType.APPLICATION_JSON),
        Map.entry("zip", MediaType.parseMediaType("application/zip")),
        Map.entry("doc", MediaType.parseMediaType("application/msword")),
        Map.entry("docx", MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
        Map.entry("xls", MediaType.parseMediaType("application/vnd.ms-excel")),
        Map.entry("xlsx", MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")),
        Map.entry("ppt", MediaType.parseMediaType("application/vnd.ms-powerpoint")),
        Map.entry("pptx", MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.presentationml.presentation"))
    );

    private MediaAttachmentHelper() {
    }

    public record PreparedAttachment(
        String objectKey,
        String fileName,
        MediaType mediaType,
        byte[] bytes
    ) {
    }

    public static MediaType resolveMediaType(String objectKey) {
        if (objectKey == null || !objectKey.contains(".")) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        String ext = objectKey.substring(objectKey.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        return EXTENSION_MEDIA_TYPES.getOrDefault(ext, MediaType.APPLICATION_OCTET_STREAM);
    }

    public static PreparedAttachment prepareChatAttachment(
        UUID userId,
        MultipartFile file,
        boolean imageOnly
    ) {
        String label = imageOnly ? "Photo" : "File";
        if (file == null || file.isEmpty()) {
            throw new BadRequestException(label + " is required");
        }
        if (file.getSize() >= FIVE_MEGABYTES) {
            throw new BadRequestException(label + " must be smaller than 5 MB");
        }

        byte[] rawBytes;
        try {
            rawBytes = file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Could not read uploaded " + label.toLowerCase(Locale.ROOT));
        }
        if (rawBytes.length >= FIVE_MEGABYTES) {
            throw new BadRequestException(label + " must be smaller than 5 MB");
        }

        String sanitizedName = sanitizeFileName(file.getOriginalFilename(), imageOnly ? "photo.jpg" : "document");
        String detectedImageExt = detectImageFormat(rawBytes);

        if (detectedImageExt != null) {
            byte[] storedBytes;
            String ext = detectedImageExt;
            if ("png".equals(detectedImageExt) || "jpg".equals(detectedImageExt)) {
                storedBytes = reencodeImageWithoutMetadata(rawBytes, detectedImageExt);
            } else {
                storedBytes = rawBytes;
            }
            if (storedBytes.length >= FIVE_MEGABYTES) {
                throw new BadRequestException("Processed photo must be smaller than 5 MB");
            }
            String objectKey = "chat-img-" + userId + "-" + UUID.randomUUID() + "." + ext;
            return new PreparedAttachment(
                objectKey,
                sanitizedName,
                resolveMediaType(objectKey),
                storedBytes
            );
        }

        if (imageOnly) {
            throw new BadRequestException("Please upload a valid PNG, JPEG, or WebP photo");
        }

        String ext = extractExtension(sanitizedName);
        if (ext == null || !EXTENSION_MEDIA_TYPES.containsKey(ext)
            || "png".equals(ext) || "jpg".equals(ext) || "jpeg".equals(ext) || "webp".equals(ext)) {
            throw new BadRequestException(
                "Unsupported document type. Supported: PDF, TXT, CSV, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, JSON"
            );
        }
        validateDocumentMagicBytes(ext, rawBytes);

        String objectKey = "chat-doc-" + userId + "-" + UUID.randomUUID() + "." + ext;
        return new PreparedAttachment(
            objectKey,
            sanitizedName,
            EXTENSION_MEDIA_TYPES.get(ext),
            rawBytes
        );
    }

    private static String detectImageFormat(byte[] bytes) {
        if (bytes.length >= 8
            && (bytes[0] & 0xFF) == 0x89
            && bytes[1] == 0x50
            && bytes[2] == 0x4E
            && bytes[3] == 0x47) {
            return "png";
        }
        if (bytes.length >= 3
            && (bytes[0] & 0xFF) == 0xFF
            && (bytes[1] & 0xFF) == 0xD8
            && (bytes[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        if (bytes.length >= 12
            && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
            && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
            return "webp";
        }
        return null;
    }

    private static byte[] reencodeImageWithoutMetadata(byte[] rawBytes, String format) {
        try {
            BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (decoded == null
                || decoded.getWidth() <= 0
                || decoded.getHeight() <= 0
                || decoded.getWidth() > MAX_DIMENSION
                || decoded.getHeight() > MAX_DIMENSION) {
                throw new BadRequestException("Invalid or oversized image dimensions");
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
                throw new BadRequestException("Could not encode sanitized image");
            }
            return out.toByteArray();
        } catch (IOException ex) {
            throw new BadRequestException("Corrupt or unreadable image file");
        }
    }

    private static void validateDocumentMagicBytes(String ext, byte[] bytes) {
        if ("pdf".equals(ext)) {
            if (bytes.length < 4 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F') {
                throw new BadRequestException("Invalid PDF file");
            }
        } else if ("zip".equals(ext) || "docx".equals(ext) || "xlsx".equals(ext) || "pptx".equals(ext)) {
            if (bytes.length < 2 || bytes[0] != 'P' || bytes[1] != 'K') {
                throw new BadRequestException("Invalid " + ext.toUpperCase(Locale.ROOT) + " archive file");
            }
        }
    }

    private static String extractExtension(String name) {
        int idx = name.lastIndexOf('.');
        if (idx <= 0 || idx == name.length() - 1) {
            return null;
        }
        return name.substring(idx + 1).toLowerCase(Locale.ROOT);
    }

    private static String sanitizeFileName(String rawName, String fallback) {
        if (rawName == null || rawName.isBlank()) {
            return fallback;
        }
        String base = rawName.replace('\\', '/');
        int slash = base.lastIndexOf('/');
        if (slash >= 0) {
            base = base.substring(slash + 1);
        }
        String cleaned = base.replaceAll("[^a-zA-Z0-9._ -]", "_").trim();
        if (cleaned.isEmpty()) {
            return fallback;
        }
        return cleaned.length() > 180 ? cleaned.substring(0, 180) : cleaned;
    }
}
