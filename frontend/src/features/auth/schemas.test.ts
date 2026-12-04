import { describe, expect, it } from "vitest";
import { registerSchema } from "./schemas";

describe("registerSchema validation and password policy", () => {
  it("rejects weak passwords", () => {
    const result = registerSchema.safeParse({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      city: "Bengaluru",
      password: "weak",
      confirmPassword: "weak",
      acceptPolicies: true,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes("password"))).toBe(true);
    }
  });

  it("accepts simple registration input without age gate", () => {
    const result = registerSchema.safeParse({
      fullName: "Aarav Sharma",
      username: "aarav_sharma",
      email: "aarav@example.com",
      dateOfBirth: "2000-01-01",
      city: "Bengaluru",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptPolicies: true,
    });

    expect(result.success).toBe(true);
  });

  it("requires policy consent acceptance", () => {
    const result = registerSchema.safeParse({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptPolicies: false,
    });

    expect(result.success).toBe(false);
  });
});
