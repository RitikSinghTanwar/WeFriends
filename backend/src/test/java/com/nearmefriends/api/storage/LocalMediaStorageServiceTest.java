package com.nearmefriends.api.storage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.nearmefriends.api.common.ApiExceptions.BadRequestException;
import com.nearmefriends.api.config.StorageProperties;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;

class LocalMediaStorageServiceTest {

    @TempDir
    Path tempDir;

    private LocalMediaStorageService storageService;

    @BeforeEach
    void setUp() {
        storageService = new LocalMediaStorageService(
            new StorageProperties(tempDir.toString(), 1024 * 1024L, null, null, null, null, null, null),
            null
        );
    }

    @Test
    void storesAndLoadsValidSanitizedPng() throws Exception {
        BufferedImage img = new BufferedImage(12, 12, BufferedImage.TYPE_INT_ARGB);
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);

        MockMultipartFile file = new MockMultipartFile(
            "file",
            "avatar.png",
            "image/png",
            baos.toByteArray()
        );

        String key = storageService.storeProfilePhoto(UUID.randomUUID(), file);
        assertTrue(key.startsWith("avatar-") && key.endsWith(".png"));

        var loaded = storageService.loadMedia(key);
        assertEquals(MediaType.IMAGE_PNG, loaded.mediaType());
        assertNotNull(loaded.resource());
        assertTrue(loaded.resource().exists());
    }

    @Test
    void rejectsSpoofedNonImageBytes() {
        MockMultipartFile spoofed = new MockMultipartFile(
            "file",
            "evil.png",
            "image/png",
            "not-an-image".getBytes(StandardCharsets.UTF_8)
        );

        assertThrows(
            BadRequestException.class,
            () -> storageService.storeProfilePhoto(UUID.randomUUID(), spoofed)
        );
    }

    @Test
    void rejectsOversizedFile() {
        byte[] big = new byte[1024 * 1024 + 10];
        MockMultipartFile file = new MockMultipartFile("file", "big.png", "image/png", big);

        assertThrows(
            BadRequestException.class,
            () -> storageService.storeProfilePhoto(UUID.randomUUID(), file)
        );
    }

    @Test
    void rejectsPathTraversalOnLoad() {
        assertThrows(BadRequestException.class, () -> storageService.loadMedia("../secret.png"));
        assertThrows(BadRequestException.class, () -> storageService.loadMedia("sub/avatar.png"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void fallsBackToDatabaseMediaWhenDiskFileIsMissing() {
        StoredMediaRepository repo = mock(StoredMediaRepository.class);

        StoredMediaEntity stored = new StoredMediaEntity();
        stored.setObjectKey("avatar-db-only.png");
        stored.setContentType(MediaType.IMAGE_PNG_VALUE);
        stored.setData(new byte[]{1, 2, 3, 4});
        when(repo.findById("avatar-db-only.png")).thenReturn(Optional.of(stored));

        LocalMediaStorageService dbBacked = new LocalMediaStorageService(
            new StorageProperties(tempDir.toString(), 1024 * 1024L, null, null, null, null, null, null),
            repo
        );

        var loaded = dbBacked.loadMedia("avatar-db-only.png");
        assertEquals(MediaType.IMAGE_PNG, loaded.mediaType());
        assertNotNull(loaded.resource());
    }

    @Test
    void resolvesToonPresetKeyDirectlyWithoutMediaPrefix() {
        assertEquals("toon:sunny", storageService.resolveMediaUrl("toon:sunny"));
        assertEquals("/api/v1/media/avatar-1.png", storageService.resolveMediaUrl("avatar-1.png"));
    }

    @Test
    void storesSafeChatDocumentsAndRejectsFiveMbOrUnsafeFiles() {
        byte[] pdfBytes = "%PDF-1.4\n%test".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        MockMultipartFile pdf = new MockMultipartFile("file", "agenda.pdf", "application/pdf", pdfBytes);

        var stored = storageService.storeChatAttachment(UUID.randomUUID(), pdf, false);
        assertTrue(stored.objectKey().startsWith("chat-doc-"));
        assertTrue(stored.objectKey().endsWith(".pdf"));
        assertEquals("agenda.pdf", stored.fileName());

        byte[] fiveMbExact = new byte[5 * 1024 * 1024];
        MockMultipartFile oversized = new MockMultipartFile("file", "huge.pdf", "application/pdf", fiveMbExact);
        assertThrows(
            BadRequestException.class,
            () -> storageService.storeChatAttachment(UUID.randomUUID(), oversized, false)
        );

        MockMultipartFile script = new MockMultipartFile(
            "file",
            "xss.html",
            "text/html",
            "<script>alert(1)</script>".getBytes(java.nio.charset.StandardCharsets.UTF_8)
        );
        assertThrows(
            BadRequestException.class,
            () -> storageService.storeChatAttachment(UUID.randomUUID(), script, false)
        );
    }
}

