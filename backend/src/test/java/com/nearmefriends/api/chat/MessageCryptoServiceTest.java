package com.nearmefriends.api.chat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class MessageCryptoServiceTest {

    @Test
    void encryptsAndDecryptsUtf8MessagesWithUniqueIvs() {
        MessageCryptoService crypto = new MessageCryptoService("unit-test-secret-key", "");

        String original = "Hey 👋 let's meet near Indiranagar at 7:30 PM!";
        String cipherOne = crypto.encrypt(original);
        String cipherTwo = crypto.encrypt(original);

        assertTrue(cipherOne.startsWith(MessageCryptoService.CIPHER_PREFIX));
        assertTrue(cipherTwo.startsWith(MessageCryptoService.CIPHER_PREFIX));
        assertNotEquals(cipherOne, cipherTwo);
        assertNotEquals(original, cipherOne);
        assertEquals(original, crypto.decryptIfNeeded(cipherOne));
        assertEquals(original, crypto.decryptIfNeeded(cipherTwo));
    }

    @Test
    void preservesLegacyPlaintextAndNullValuesSafely() {
        MessageCryptoService crypto = new MessageCryptoService("", "fallback-jwt-secret");

        assertNull(crypto.encrypt(null));
        assertNull(crypto.decryptIfNeeded(null));
        assertEquals("Legacy plaintext hello", crypto.decryptIfNeeded("Legacy plaintext hello"));

        String tampered = MessageCryptoService.CIPHER_PREFIX + "AAAA";
        assertEquals(tampered, crypto.decryptIfNeeded(tampered));
    }
}
