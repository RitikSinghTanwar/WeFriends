import { createAvatar } from "@dicebear/core";
import * as toonHead from "@dicebear/toon-head";

const TOON_BG_PALETTE = [
  "c7d2fe",
  "ddd6fe",
  "bfdbfe",
  "fbcfe8",
  "fed7aa",
  "a7f3d0",
];

const avatarCache = new Map<string, string>();

export function dicebearUrl(
  seed: string,
  gender?: string | null
): string {
  // Use the same deterministic seed across cards, map, chats, and notifications
  // so every user's fallback avatar stays identical even when gender isn't sent.
  void gender;
  const normalizedSeed = seed.trim().toLowerCase() || "doodle";
  const cached = avatarCache.get(normalizedSeed);
  if (cached) {
    return cached;
  }

  const rawUri = createAvatar(toonHead, {
    seed: normalizedSeed,
    size: 128,
    backgroundColor: TOON_BG_PALETTE,
    backgroundType: ["solid"],
    mouth: ["laugh", "smile", "agape"],
    eyebrows: ["happy", "raised", "neutral"],
  }).toDataUri();

  const safeUri = rawUri.replace(/'/g, "%27");
  avatarCache.set(normalizedSeed, safeUri);
  return safeUri;
}
