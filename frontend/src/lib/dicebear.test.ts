import { describe, expect, it } from "vitest";
import { dicebearUrl } from "./dicebear";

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
});
