import { test, expect, Locator } from "@playwright/test";

test("Verify Playwright Locators", async ({ page }) => {
  await page.goto(
    "https://opensource-demo.orangehrmlive.com/web/index.php/auth/login",
  );
  await page.getByRole("textbox", { name: "username" }).fill("Admin");
  await page.getByPlaceholder("Password").fill("admin123");

  const LoginButtonXpath: Locator = page.locator("//button[@type='submit']");
  await expect(LoginButtonXpath).toBeVisible();

  await page.getByRole("button", { name: "Login" }).click();
});
