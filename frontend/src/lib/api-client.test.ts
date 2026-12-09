import { describe, expect, it } from "vitest";
import { ApiError, resolveBackendMediaUrl, userProfileHref } from "./api-client";

describe("api-client utilities", () => {
  it("resolves relative backend media keys to API base URL", () => {
    expect(resolveBackendMediaUrl(null)).toBeNull();
    expect(resolveBackendMediaUrl("https://cdn.example.com/a.png")).toBe(
      "https://cdn.example.com/a.png"
    );
    expect(resolveBackendMediaUrl("/api/v1/media/avatar-1.png")).toBe(
      "http://localhost:8080/api/v1/media/avatar-1.png"
    );
    expect(resolveBackendMediaUrl("api/v1/media/avatar-1.png")).toBe(
      "http://localhost:8080/api/v1/media/avatar-1.png"
    );
    expect(resolveBackendMediaUrl("toon:sunny")?.startsWith("data:image/svg+xml")).toBe(
      true
    );
    expect(resolveBackendMediaUrl("data:image/svg+xml;utf8,%3Csvg/%3E")).toBe(
      "data:image/svg+xml;utf8,%3Csvg/%3E"
    );
  });

  it("builds static-export-safe profile hrefs", () => {
    expect(userProfileHref("123e4567-e89b-12d3-a456-426614174000")).toBe(
      "/users?id=123e4567-e89b-12d3-a456-426614174000"
    );
  });

  it("preserves status and field errors in ApiError", () => {
    const err = new ApiError(400, "Validation failed", { email: "Invalid" });
    expect(err.status).toBe(400);
    expect(err.message).toBe("Validation failed");
    expect(err.fieldErrors?.email).toBe("Invalid");
  });
});
