package com.nearmefriends.api.chat;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Hardware-accelerated AES-256-GCM authenticated encryption at rest for chat content.
 * Preserves backwards compatibility with legacy plaintext database rows.
 */
@Service
public class MessageCryptoService {

    public static final String CIPHER_PREFIX = "enc:v1:";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_IV_LENGTH_BYTES = 12;
    private static final int GCM_TAG_LENGTH_BITS = 128;
    private static final String DEFAULT_DEV_FALLBACK_SECRET =
        "dev-only-change-in-prod-near-me-friends-64-byte-hmac-key-2026!";

    private static final ThreadLocal<SecureRandom> RANDOM = ThreadLocal.withInitial(SecureRandom::new);

    private final SecretKey secretKey;

    public MessageCryptoService(
        @Value("${app.crypto.message-key:}") String configuredMessageKey,
        @Value("${app.auth.jwt-secret:}") String jwtSecretFallback
    ) {
        String material = (configuredMessageKey != null && !configuredMessageKey.isBlank())
            ? configuredMessageKey.trim()
            : (jwtSecretFallback != null && !jwtSecretFallback.isBlank())
                ? jwtSecretFallback.trim()
                : DEFAULT_DEV_FALLBACK_SECRET;
        this.secretKey = deriveAes256Key(material);
    }

    public static MessageCryptoService createDefault() {
        return new MessageCryptoService("", DEFAULT_DEV_FALLBACK_SECRET);
    }

    public String encrypt(String plaintext) {
        if (plaintext == null) {
            return null;
        }
        if (plaintext.startsWith(CIPHER_PREFIX)) {
            return plaintext;
        }
        try {
            byte[] iv = new byte[GCM_IV_LENGTH_BYTES];
            RANDOM.get().nextBytes(iv);

            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));

            ByteBuffer buffer = ByteBuffer.allocate(iv.length + ciphertext.length);
            buffer.put(iv);
            buffer.put(ciphertext);
            return CIPHER_PREFIX + Base64.getEncoder().encodeToString(buffer.array());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to encrypt message content", ex);
        }
    }

    public String decryptIfNeeded(String stored) {
        if (stored == null || !stored.startsWith(CIPHER_PREFIX)) {
            return stored;
        }
        try {
            String encoded = stored.substring(CIPHER_PREFIX.length());
            byte[] combined = Base64.getDecoder().decode(encoded);
            if (combined.length <= GCM_IV_LENGTH_BYTES) {
                return stored;
            }
            byte[] iv = new byte[GCM_IV_LENGTH_BYTES];
            byte[] ciphertext = new byte[combined.length - GCM_IV_LENGTH_BYTES];
            System.arraycopy(combined, 0, iv, 0, GCM_IV_LENGTH_BYTES);
            System.arraycopy(combined, GCM_IV_LENGTH_BYTES, ciphertext, 0, ciphertext.length);

            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv));
            byte[] plaintext = cipher.doFinal(ciphertext);
            return new String(plaintext, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException | GeneralSecurityException ex) {
            // Never crash conversation rendering if a key rotates or an unexpected token is encountered
            return stored;
        }
    }

    private static SecretKey deriveAes256Key(String material) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = digest.digest(("doodle:chat:aes256:" + material).getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, "AES");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
