import { expect, test } from "@playwright/test";

test.describe("Doodle PWA Smoke Suite", () => {
  test("landing page, PWA manifest, and service worker are accessible", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    await expect(page.getByText("Doodle").first()).toBeVisible();

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.ok()).toBeTruthy();
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe("Doodle");
    expect(manifest.display).toBe("standalone");
    expect(Array.isArray(manifest.icons)).toBeTruthy();

    const swRes = await request.get("/sw.js");
    expect(swRes.ok()).toBeTruthy();
  });

  test("register page validates email and policy acceptance client-side", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();

    await page.getByPlaceholder("Aarav Sharma").fill("Test User");
    await page.getByPlaceholder("you@example.com").fill("invalid-email");
    await page.getByRole("button", { name: /create account/i }).click();

    await expect(
      page.getByText(/valid email address/i)
    ).toBeVisible();
  });

  test("discover page renders map HUD and responsive navigation", async ({
    page,
  }) => {
    await page.goto("/discover");
    await expect(
      page.getByPlaceholder("Search area or interests...")
    ).toBeVisible();
    await page.getByRole("button", { name: "Cards" }).click();
    await expect(page.getByRole("button", { name: "Map" })).toBeVisible();
  });
});
