import { describe, expect, it } from "vitest";
import {
  dicebearUrl,
  extractToonPresetId,
  generateRandomToonPresetId,
  resolveToonAvatarUrl,
  TOON_AVATAR_PRESETS,
} from "./dicebear";

describe("dicebearUrl (Toon Head)", () => {
  it("generates a local SVG data URI with no unescaped single quotes", () => {
    const uri = dicebearUrl("Vikram");
    expect(uri.startsWith("data:image/svg+xml")).toBe(true);
    expect(uri.includes("'")).toBe(false);
  });

  it("stays identical across gender hints so notification avatars match cards", () => {
    expect(dicebearUrl("Ananya", "Female")).toBe(dicebearUrl("Ananya"));
    expect(dicebearUrl("Ritik Singh", "Male")).toBe(dicebearUrl("ritik singh", null));
  });

  it("produces distinct avatars for different users", () => {
    expect(dicebearUrl("Aarav")).not.toBe(dicebearUrl("Meera"));
  });

  it("provides unique curated presets and resolves toon:<id> keys consistently", () => {
    const uris = TOON_AVATAR_PRESETS.map((preset) => resolveToonAvatarUrl(`toon:${preset.id}`));
    expect(new Set(uris).size).toBe(TOON_AVATAR_PRESETS.length);
    expect(extractToonPresetId("toon:Sunny")).toBe("sunny");
    expect(resolveToonAvatarUrl("toon:milo")).toBe(dicebearUrl("toon:milo"));
    expect(resolveToonAvatarUrl("/api/v1/media/photo.jpg")).toBeNull();
    expect(generateRandomToonPresetId()).toMatch(/^custom-[a-z0-9]{6,10}$/);
  });
});
