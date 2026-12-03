import { expect, test } from "@playwright/test";

test.describe("Near Me Friends PWA Smoke Suite", () => {
  test("landing page, PWA manifest, and service worker are accessible", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    await expect(page.getByText("Near Me Friends")).toBeVisible();

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.ok()).toBeTruthy();
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe("Near Me Friends");
    expect(manifest.display).toBe("standalone");
    expect(Array.isArray(manifest.icons)).toBeTruthy();

    const swRes = await request.get("/sw.js");
    expect(swRes.ok()).toBeTruthy();
  });

  test("register page enforces 18+ age gate client-side", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /create account/i })).toBeVisible();

    const today = new Date();
    const minorDob = `${today.getFullYear() - 16}-06-15`;
    await page.getByLabel(/full name/i).fill("Test User");
    await page.getByLabel(/email/i).fill("minor@example.com");
    await page.getByLabel(/date of birth/i).fill(minorDob);
    await page.getByRole("button", { name: /create account/i }).click();

    await expect(
      page.getByText(/at least 18 years old/i)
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
