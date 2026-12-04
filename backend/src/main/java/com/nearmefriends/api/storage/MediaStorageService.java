package com.nearmefriends.api.storage;

import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;

public interface MediaStorageService {

    record StoredMedia(Resource resource, MediaType mediaType) {
    }

    String storeProfilePhoto(UUID userId, MultipartFile file);

    String storePostMedia(UUID userId, MultipartFile file);

    StoredMedia loadMedia(String objectKey);

    String resolveMediaUrl(String objectKey);

    void deleteMedia(String objectKey);
}

