import { expect, test } from "@playwright/test";

test("loads the intelligence console and shows seeded metrics", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("Ireland's company register, surfaced like signal.")).toBeVisible();
  await expect(page.locator("#changeFeed").getByText("LINALA MANAGEMENT LIMITED")).toBeVisible();
  await expect(page.locator("#dbCount")).toContainText("records");
  await expect(page.locator("#changeFeed").getByText("Laois")).toBeVisible();
});

test("searches for a company and opens the detail modal", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("Company search").fill("LINALA");
  await page.getByRole("button", { name: "Search" }).click();

  const resultCard = page.locator(".result-card").filter({ hasText: "LINALA MANAGEMENT LIMITED" }).first();
  await expect(resultCard).toBeVisible();
  await resultCard.click();

  await expect(page.getByRole("heading", { name: "LINALA MANAGEMENT LIMITED" })).toBeVisible();
  await expect(page.locator("#modalDetails").getByText("Business and other management consultancy activities")).toBeVisible();
});

test("filters by county and finds the matching record", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("County").fill("Kerry");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page.getByText("ORBITUS HR LIMITED")).toBeVisible();
  await expect(page.locator(".result-card")).toContainText(["Kerry"]);
});
