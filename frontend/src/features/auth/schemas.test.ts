import { describe, expect, it } from "vitest";
import { registerSchema } from "./schemas";

describe("registerSchema 18+ age gate and password policy", () => {
  it("rejects users under 18 years old", () => {
    const today = new Date();
    const under18Dob = `${today.getFullYear() - 17}-01-01`;

    const result = registerSchema.safeParse({
      fullName: "Young User",
      email: "young@example.com",
      dateOfBirth: under18Dob,
      city: "Bengaluru",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptPolicies: true,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes("dateOfBirth"))).toBe(true);
    }
  });

  it("accepts verified adult registration input", () => {
    const result = registerSchema.safeParse({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      dateOfBirth: "1999-05-15",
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
      dateOfBirth: "1999-05-15",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptPolicies: false,
    });

    expect(result.success).toBe(false);
  });
});
