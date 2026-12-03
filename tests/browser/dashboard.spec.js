import { expect, test } from "@playwright/test";
import { history } from "../../lib/model.mjs";
let errors = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource"))
      errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.url().startsWith("http://127.0.0.1:3101/") && r.status() >= 400)
      errors.push(r.status() + " " + r.url());
  });
  page.on("requestfailed", (r) => {
    if (
      r.url().startsWith("http://127.0.0.1:3101/") &&
      !r.failure()?.errorText.includes("ABORTED")
    )
      errors.push(r.url() + " " + r.failure()?.errorText);
  });
});
test.afterEach(() => expect(errors).toEqual([]));
test("dashboard, navigation and scenarios", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Executive dashboard" }),
  ).toBeVisible();
  await expect(page.getByText("17.30 TMC", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Drought simulator" }).click();
  await page.getByRole("button", { name: "drought", exact: true }).click();
  await expect(page.getByText("12.19 TMC", { exact: true })).toBeVisible();
  await expect(page.getByText("2.81 TMC", { exact: true })).toBeVisible();
  for (const title of [
    "Sensor monitoring",
    "Reservoir profile",
    "Historical analytics",
    "Water forecast",
    "Interstate allocation",
    "Water demand",
    "Release optimiser",
    "Sedimentation",
    "Intervention planner",
    "Data source centre",
    "Advisory reports",
    "Settings",
  ]) {
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: title, exact: true, level: 1 }),
    ).toBeVisible();
  }
});
test("forecast horizons, guided allocation and PDF", async ({ page }) => {
  await page.goto("/forecast");
  await page.getByLabel("Forecast horizon", { exact: true }).selectOption("d7");
  await expect(
    page.getByText(/Recent seven-day inflow persistence/),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Daily water balance" }),
  ).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(7);
  await page.getByRole("button", { name: "Save daily forecast" }).click();
  await expect(page.getByRole("status")).toHaveText("7-day forecast saved.");
  const latest = await page.evaluate(async () => {
    const response = await fetch("/api/forecast/history?mode=demo");
    return (await response.json()).at(-1);
  });
  expect(latest.resolution).toBe("daily");
  expect(latest.projection.periods).toHaveLength(7);
  await expect(page.locator("tbody tr").last()).toContainText(latest.projection.periods[6].date);
  await page.getByRole("link", { name: "Interstate allocation" }).click();
  await page
    .getByRole("button", { name: "Demonstrate 10 L collection" })
    .click();
  await expect(page.locator("tbody")).toContainText("2.70");
  await page.getByRole("link", { name: "Advisory reports" }).click();
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect((await wait).suggestedFilename()).toMatch(/\.pdf$/);
});
test("monthly import uses isolated planning records", async ({ page }) => {
  await page.goto("/data-sources");
  const csv =
    "date,storageTmc,inflowTmc,rainfallMm\n" +
    history()
      .slice(-36)
      .map((r, i) =>
        [r.date.slice(0, 7) + "-01", 18 + i / 100, r.inflow, r.rainfall].join(
          ",",
        ),
      )
      .join("\n");
  await page.getByLabel("File", { exact: true }).setInputFiles({
    name: "browser-test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByLabel("Source / citation").fill("Automated test fixture");
  await page.getByRole("button", { name: "Import dataset" }).click();
  await expect(page.getByRole("status")).toContainText("36 monthly records");
  await page.getByLabel("Application mode").selectOption("planning");
  await page.getByRole("link", { name: "Executive dashboard" }).click();
  await expect(page.locator(".metrics")).toContainText("18.35");
  await page.getByLabel("Application mode").selectOption("demo");
  await expect(page.locator(".metrics")).toContainText("20.00");
});
test("mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("link", { name: "Water forecast" }).click();
  await expect(
    page.getByRole("heading", { name: "Water forecast", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
