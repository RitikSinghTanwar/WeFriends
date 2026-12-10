package com.nearmefriends.api.storage;

import com.nearmefriends.api.storage.MediaStorageService.StoredMedia;
import java.time.Duration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/media")
public class MediaController {

    private final MediaStorageService mediaStorageService;

    public MediaController(MediaStorageService mediaStorageService) {
        this.mediaStorageService = mediaStorageService;
    }

    @GetMapping("/{objectKey}")
    public ResponseEntity<Resource> getMedia(@PathVariable String objectKey) {
        StoredMedia stored = mediaStorageService.loadMedia(objectKey);
        var builder = ResponseEntity.ok()
            .contentType(stored.mediaType())
            .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
            .header("X-Content-Type-Options", "nosniff");
        if (!"image".equalsIgnoreCase(stored.mediaType().getType())) {
            builder.header("Content-Disposition", "attachment");
        }
        return builder.body(stored.resource());
    }
}
