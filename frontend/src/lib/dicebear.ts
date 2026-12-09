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

export const TOON_AVATAR_PREFIX = "toon:";

export interface ToonAvatarPreset {
  id: string;
  label: string;
  options: Partial<toonHead.Options> & { backgroundColor?: string[] };
}

export const TOON_AVATAR_PRESETS: readonly ToonAvatarPreset[] = [
  {
    id: "sunny",
    label: "Sunny",
    options: {
      hair: ["bun"],
      rearHair: ["longWavy"],
      rearHairProbability: 100,
      eyes: ["happy"],
      eyebrows: ["happy"],
      mouth: ["laugh"],
      clothes: ["openJacket"],
      backgroundColor: ["fed7aa"],
    },
  },
  {
    id: "milo",
    label: "Milo",
    options: {
      hair: ["spiky"],
      rearHairProbability: 0,
      beardProbability: 0,
      eyes: ["wide"],
      eyebrows: ["raised"],
      mouth: ["laugh"],
      clothes: ["tShirt"],
      backgroundColor: ["bfdbfe"],
    },
  },
  {
    id: "zara",
    label: "Zara",
    options: {
      hair: ["sideComed"],
      rearHair: ["shoulderHigh"],
      rearHairProbability: 100,
      eyes: ["wink"],
      eyebrows: ["happy"],
      mouth: ["smile"],
      clothes: ["turtleNeck"],
      backgroundColor: ["fbcfe8"],
    },
  },
  {
    id: "kai",
    label: "Kai",
    options: {
      hair: ["undercut"],
      rearHairProbability: 0,
      beard: ["chin"],
      beardProbability: 100,
      eyes: ["happy"],
      eyebrows: ["neutral"],
      mouth: ["smile"],
      clothes: ["openJacket"],
      backgroundColor: ["a7f3d0"],
    },
  },
  {
    id: "ananya",
    label: "Ananya",
    options: {
      hair: ["sideComed"],
      rearHair: ["longStraight"],
      rearHairProbability: 100,
      eyes: ["happy"],
      eyebrows: ["raised"],
      mouth: ["laugh"],
      clothes: ["dress"],
      backgroundColor: ["ddd6fe"],
    },
  },
  {
    id: "kabir",
    label: "Kabir",
    options: {
      hair: ["sideComed"],
      rearHairProbability: 0,
      beard: ["fullBeard"],
      beardProbability: 100,
      eyes: ["humble"],
      eyebrows: ["happy"],
      mouth: ["smile"],
      clothes: ["shirt"],
      backgroundColor: ["c7d2fe"],
    },
  },
  {
    id: "noor",
    label: "Noor",
    options: {
      hair: ["bun"],
      rearHair: ["neckHigh"],
      rearHairProbability: 100,
      eyes: ["wide"],
      eyebrows: ["happy"],
      mouth: ["agape"],
      clothes: ["turtleNeck"],
      backgroundColor: ["fed7aa"],
    },
  },
  {
    id: "leo",
    label: "Leo",
    options: {
      hair: ["spiky"],
      rearHairProbability: 0,
      beard: ["chinMoustache"],
      beardProbability: 100,
      eyes: ["wink"],
      eyebrows: ["raised"],
      mouth: ["laugh"],
      clothes: ["openJacket"],
      backgroundColor: ["bfdbfe"],
    },
  },
  {
    id: "maya",
    label: "Maya",
    options: {
      hair: ["undercut"],
      rearHair: ["longWavy"],
      rearHairProbability: 100,
      eyes: ["bow"],
      eyebrows: ["happy"],
      mouth: ["smile"],
      clothes: ["tShirt"],
      backgroundColor: ["fbcfe8"],
    },
  },
  {
    id: "dev",
    label: "Dev",
    options: {
      hair: ["sideComed"],
      rearHairProbability: 0,
      beardProbability: 0,
      eyes: ["happy"],
      eyebrows: ["neutral"],
      mouth: ["agape"],
      clothes: ["shirt"],
      backgroundColor: ["a7f3d0"],
    },
  },
  {
    id: "tara",
    label: "Tara",
    options: {
      hair: ["bun"],
      rearHair: ["shoulderHigh"],
      rearHairProbability: 100,
      eyes: ["wink"],
      eyebrows: ["raised"],
      mouth: ["smile"],
      clothes: ["dress"],
      backgroundColor: ["c7d2fe"],
    },
  },
  {
    id: "rohan",
    label: "Rohan",
    options: {
      hair: ["undercut"],
      rearHairProbability: 0,
      beard: ["moustacheTwirl"],
      beardProbability: 100,
      eyes: ["wide"],
      eyebrows: ["happy"],
      mouth: ["laugh"],
      clothes: ["turtleNeck"],
      backgroundColor: ["ddd6fe"],
    },
  },
  {
    id: "aria",
    label: "Aria",
    options: {
      hair: ["spiky"],
      rearHair: ["longStraight"],
      rearHairProbability: 100,
      eyes: ["happy"],
      eyebrows: ["happy"],
      mouth: ["laugh"],
      clothes: ["openJacket"],
      backgroundColor: ["a7f3d0"],
    },
  },
  {
    id: "sam",
    label: "Sam",
    options: {
      hair: ["bun"],
      rearHairProbability: 0,
      beardProbability: 0,
      eyes: ["humble"],
      eyebrows: ["neutral"],
      mouth: ["smile"],
      clothes: ["tShirt"],
      backgroundColor: ["fed7aa"],
    },
  },
  {
    id: "diya",
    label: "Diya",
    options: {
      hair: ["sideComed"],
      rearHair: ["longWavy"],
      rearHairProbability: 100,
      eyes: ["wide"],
      eyebrows: ["happy"],
      mouth: ["smile"],
      clothes: ["shirt"],
      backgroundColor: ["fbcfe8"],
    },
  },
  {
    id: "arjun",
    label: "Arjun",
    options: {
      hair: ["undercut"],
      rearHairProbability: 0,
      beard: ["longBeard"],
      beardProbability: 100,
      eyes: ["happy"],
      eyebrows: ["raised"],
      mouth: ["smile"],
      clothes: ["tShirt"],
      backgroundColor: ["bfdbfe"],
    },
  },
];

const PRESET_BY_ID = new Map(
  TOON_AVATAR_PRESETS.map((preset) => [preset.id, preset])
);

const avatarCache = new Map<string, string>();

export function extractToonPresetId(value?: string | null): string | null {
  if (!value || !value.startsWith(TOON_AVATAR_PREFIX)) {
    return null;
  }
  const id = value.slice(TOON_AVATAR_PREFIX.length).trim().toLowerCase();
  return id || null;
}

export function generateRandomToonPresetId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `custom-${randomPart.padEnd(6, "0")}`;
}

export function toonPresetUri(presetId: string): string {
  const normalizedId = presetId.trim().toLowerCase() || "sunny";
  const cacheKey = `${TOON_AVATAR_PREFIX}${normalizedId}`;
  const cached = avatarCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const preset = PRESET_BY_ID.get(normalizedId);
  const rawUri = createAvatar(toonHead, {
    seed: `preset-${normalizedId}`,
    size: 128,
    backgroundColor: TOON_BG_PALETTE,
    backgroundType: ["solid"],
    mouth: ["laugh", "smile", "agape"],
    eyebrows: ["happy", "raised", "neutral"],
    ...(preset ? preset.options : {}),
  }).toDataUri();

  const safeUri = rawUri.replace(/'/g, "%27");
  avatarCache.set(cacheKey, safeUri);
  return safeUri;
}

export function resolveToonAvatarUrl(value?: string | null): string | null {
  const presetId = extractToonPresetId(value);
  return presetId ? toonPresetUri(presetId) : null;
}

export function dicebearUrl(
  seed: string,
  gender?: string | null
): string {
  // Use the same deterministic seed across cards, map, chats, and notifications
  // so every user's fallback avatar stays identical even when gender isn't sent.
  void gender;
  const explicitPreset = extractToonPresetId(seed);
  if (explicitPreset) {
    return toonPresetUri(explicitPreset);
  }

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
