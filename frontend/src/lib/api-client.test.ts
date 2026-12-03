import { describe, expect, it } from "vitest";
import { ApiError, resolveBackendMediaUrl } from "./api-client";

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
  });

  it("preserves status and field errors in ApiError", () => {
    const err = new ApiError(400, "Validation failed", { email: "Invalid" });
    expect(err.status).toBe(400);
    expect(err.message).toBe("Validation failed");
    expect(err.fieldErrors?.email).toBe("Invalid");
  });
});
