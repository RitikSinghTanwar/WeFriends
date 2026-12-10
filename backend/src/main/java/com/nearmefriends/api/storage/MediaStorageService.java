package com.nearmefriends.api.storage;

import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;

public interface MediaStorageService {

    String TOON_AVATAR_PREFIX = "toon:";

    static boolean isToonAvatarKey(String objectKey) {
        return objectKey != null && objectKey.startsWith(TOON_AVATAR_PREFIX);
    }

    record StoredMedia(Resource resource, MediaType mediaType) {
    }

    record StoredAttachment(
        String objectKey,
        String fileName,
        String contentType,
        long sizeBytes
    ) {
    }

    String storeProfilePhoto(UUID userId, MultipartFile file);

    String storePostMedia(UUID userId, MultipartFile file);

    default StoredAttachment storeChatAttachment(UUID userId, MultipartFile file, boolean imageOnly) {
        throw new UnsupportedOperationException("Chat attachment storage not implemented");
    }

    StoredMedia loadMedia(String objectKey);

    String resolveMediaUrl(String objectKey);

    void deleteMedia(String objectKey);
}

