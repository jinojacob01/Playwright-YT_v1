import { test, expect, Locator, Page } from "@playwright/test";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

/*
 * Tests for practice-app/index.html
 *
 * The page is opened straight from disk, so Live Server does not need to be running.
 * To use Live Server instead, change PAGE_URL to "http://127.0.0.1:5500/practice-app/index.html".
 *
 * Run all:          npx playwright test practicePage
 * Run one section:  npx playwright test practicePage -g "Dropdowns"
 * Watch it run:     npx playwright test practicePage --headed
 */
const PAGE_URL = pathToFileURL(path.join(__dirname, "../practice-app/index.html")).href;

// Opens the custom calendar on a field and picks a day using the year/month dropdowns.
async function pickDate(page: Page, field: Locator, year: string, month: string, day: string) {
  await field.click();
  await page.getByLabel("Picker year").selectOption(year);
  await page.getByLabel("Picker month").selectOption({ label: month });
  await page.getByRole("button", { name: `${day} ${month} ${year}` }).click();
}

test.describe("Practice page", () => {
  // Runs before every test: each test starts on a freshly loaded page.
  test.beforeEach(async ({ page }) => {
    await page.goto(PAGE_URL);
  });

  // ─────────────────────────────────────────────────────────────
  test("Page basics: title, URL, heading, navigation", async ({ page }) => {
    await expect(page).toHaveTitle("Playwright Practice Page");
    await expect(page).toHaveURL(/practice-app\/index\.html$/);

    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Playwright Practice Page");
    await expect(page.getByTestId("page-heading")).toBeVisible();

    const navLinks = page.getByRole("navigation", { name: "Sections" }).getByRole("link");
    await expect(navLinks).toHaveCount(18);
    await expect(navLinks.first()).toHaveText("Text inputs");
    await expect(navLinks.last()).toHaveAttribute("href", "#scroll");

    // Plain values (not locators) use the "generic" matchers: toBe, toEqual, toContain …
    const linkTexts = await navLinks.allTextContents();
    expect(linkTexts).toContain("Iframes");
    expect(linkTexts.length).toBeGreaterThan(10);

    // Soft assertions: a failure is reported but the test keeps going.
    await expect.soft(page.getByRole("heading", { name: "1. Text inputs" })).toBeVisible();
    await expect.soft(page.getByRole("heading", { name: "18. Scrolling" })).toBeAttached();

    // Clicking an anchor link changes the URL hash.
    await page.getByRole("link", { name: "Tables" }).click();
    await expect(page).toHaveURL(/#tables$/);

    // Save a screenshot into the test's output folder (test-results/…).
    await page.screenshot({ path: test.info().outputPath("full-page.png"), fullPage: true });
  });

  // ─────────────────────────────────────────────────────────────
  test("1. Text inputs", async ({ page }) => {
    await test.step("Fill each text field and check its value", async () => {
      const fields: [Locator, string][] = [
        [page.getByLabel("First name"), "Jino"],
        [page.getByLabel("Last name"), "Jacob"],
        [page.getByLabel("Email", { exact: true }), "jino@example.com"],
        [page.getByLabel("Password", { exact: true }), "Secret@123"],
        [page.getByLabel("Age", { exact: true }), "30"], // exact: "Age" is also inside "Disk usage"
        [page.getByLabel("Phone"), "+91 98765 43210"],
        [page.getByLabel("Website"), "https://playwright.dev"],
        [page.getByRole("searchbox", { name: "Search" }), "locators"],
        [page.getByLabel("Meeting time"), "14:30"],
      ];
      for (const [field, value] of fields) {
        await field.fill(value);
        await expect(field).toHaveValue(value);
      }
    });

    await test.step("Attributes: type, placeholder, id", async () => {
      const email = page.getByLabel("Email", { exact: true });
      await expect(email).toHaveAttribute("type", "email");
      await expect(email).toHaveAttribute("placeholder", "name@example.com");
      await expect(email).toHaveId("email");
      await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
      await expect(page.getByLabel("Age", { exact: true })).toHaveAttribute("max", "120");
    });

    await test.step("clear() empties a field", async () => {
      const prefilled = page.getByLabel("Pre-filled value");
      await expect(prefilled).toHaveValue("Default text");
      await prefilled.clear();
      await expect(prefilled).toBeEmpty();
    });

    await test.step("maxlength stops typing after 5 characters", async () => {
      const maxlen = page.getByLabel("Max 5 characters");
      await maxlen.pressSequentially("abcdefgh");
      await expect(maxlen).toHaveValue("abcde");
      expect((await maxlen.inputValue()).length).toBe(5);
    });

    await test.step("Read-only and disabled fields", async () => {
      const readonly = page.getByLabel("Read-only field");
      await expect(readonly).toHaveValue("You cannot edit me");
      await expect(readonly).not.toBeEditable();
      await expect(readonly).toBeEnabled(); // read-only is NOT the same as disabled

      const disabled = page.getByLabel("Disabled field");
      await expect(disabled).toBeDisabled();
      await expect(disabled).not.toBeEditable();

      await expect(page.getByLabel("First name")).toBeEditable();
    });

    await test.step("Field found only by its placeholder", async () => {
      const field = page.getByPlaceholder("Placeholder only");
      await field.fill("found by placeholder");
      await expect(field).toHaveValue("found by placeholder");
      await expect(page.getByTestId("placeholder-only")).toHaveValue("found by placeholder");
    });

    await test.step("Textarea with several lines", async () => {
      const address = page.getByLabel("Address (textarea)");
      await address.fill("12 MG Road\nKochi\nKerala");
      await expect(address).toHaveValue("12 MG Road\nKochi\nKerala");
      await expect(address).toHaveValue(/Kochi/); // a regex matches part of the value
    });

    await test.step("Typing key by key updates the live mirror", async () => {
      await page.getByLabel(/Live mirror/).pressSequentially("Hello Playwright", { delay: 20 });
      await expect(page.locator("#liveOutput")).toHaveText("Hello Playwright");
    });

    await test.step("Focus", async () => {
      await page.getByLabel("Last name").focus();
      await expect(page.getByLabel("Last name")).toBeFocused();
      await expect(page.getByLabel("First name")).not.toBeFocused();
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("1b. Custom calendar fields", async ({ page }) => {
    const dob = page.getByLabel("Date of birth");
    const calendar = page.locator("#datepicker");

    await test.step("Calendar fields are read-only and the calendar starts closed", async () => {
      for (const id of ["#dob", "#appointment", "#month", "#week"]) {
        await expect(page.locator(id)).not.toBeEditable();
      }
      await expect(calendar).toBeHidden();
    });

    await test.step("Date of birth: pick with the dropdowns", async () => {
      await dob.click();
      await expect(page.getByRole("dialog", { name: "Choose date" })).toBeVisible();
      await page.getByLabel("Picker year").selectOption("1995");
      await page.getByLabel("Picker month").selectOption({ label: "August" });
      await expect(page.locator("#dpTitle")).toHaveText("August 1995");
      await page.getByRole("button", { name: "15 August 1995" }).click();

      await expect(dob).toHaveValue("15/08/1995");
      await expect(calendar).toBeHidden(); // closes after a pick
    });

    await test.step("Date of birth: calendar remembers the picked date", async () => {
      await dob.click();
      await expect(page.locator("#dpTitle")).toHaveText("August 1995");
      await expect(page.getByRole("button", { name: "15 August 1995" })).toHaveClass(/selected/);
      await page.keyboard.press("Escape");
      await expect(calendar).toBeHidden();
    });

    await test.step("Date of birth: move with the arrows until the month shows", async () => {
      await dob.click(); // calendar opens on August 1995
      while ((await page.locator("#dpTitle").textContent()) !== "December 1995") {
        await page.getByRole("button", { name: "Next month" }).click();
      }
      // pick day 25 from this month only (the grid also shows grey days from other months)
      await page.locator("#dpBody button:not(.other-month)", { hasText: /^25$/ }).click();
      await expect(dob).toHaveValue("25/12/1995");
    });

    await test.step("Appointment: date and time", async () => {
      const appointment = page.getByLabel("Appointment (date & time)");
      await appointment.click();
      await expect(page.getByRole("dialog", { name: "Choose date and time" })).toBeVisible();
      await page.getByLabel("Picker hour").selectOption("14");
      await page.getByLabel("Picker minute").selectOption("30");
      await page.getByLabel("Picker year").selectOption("2027");
      await page.getByLabel("Picker month").selectOption({ label: "January" });
      await page.getByRole("button", { name: "10 January 2027" }).click();
      await expect(appointment).toHaveValue("10/01/2027 14:30");
    });

    await test.step("Month: month buttons instead of days", async () => {
      await page.locator("#month").click();
      await expect(page.getByRole("dialog", { name: "Choose month" })).toBeVisible();
      await expect(page.locator("#dpDays")).toBeHidden();
      await expect(page.locator("#dpMonths button")).toHaveCount(12);
      await page.getByLabel("Picker year").selectOption("2027");
      await page.getByRole("button", { name: "March 2027" }).click();
      await expect(page.locator("#month")).toHaveValue("03/2027");
    });

    await test.step("Week: clicking a day selects its whole week", async () => {
      await pickDate(page, page.locator("#week"), "1995", "August", "15");
      await expect(page.locator("#week")).toHaveValue("Week 33, 1995");
      await page.locator("#week").click();
      await expect(page.locator("#dpBody button.selected")).toHaveCount(7);
    });

    await test.step("Clicking outside closes the calendar", async () => {
      await page.getByLabel("First name").click();
      await expect(calendar).toBeHidden();
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("2. Checkboxes and radio buttons", async ({ page }) => {
    const output = page.locator("#choicesOutput");

    await test.step("Radio buttons: only one can be checked", async () => {
      // exact: true, otherwise "Male" also matches "Female"
      const male = page.getByRole("radio", { name: "Male", exact: true });
      const female = page.getByRole("radio", { name: "Female" });

      await male.check();
      await expect(male).toBeChecked();
      await expect(female).not.toBeChecked();

      await female.check();
      await expect(female).toBeChecked();
      await expect(male).not.toBeChecked();
      expect(await male.isChecked()).toBe(false);

      await expect(page.getByRole("radio", { name: "Disabled option" })).toBeDisabled();
      await expect(output).toContainText("Gender: female");
    });

    await test.step("Checkboxes: check, uncheck, setChecked", async () => {
      const monday = page.getByRole("checkbox", { name: "Monday" });
      await monday.check();
      await expect(monday).toBeChecked();
      await monday.uncheck();
      await expect(monday).not.toBeChecked();
      await monday.setChecked(true);
      await expect(monday).toBeChecked({ checked: true });
    });

    await test.step("Check several days in a loop", async () => {
      for (const day of ["Tuesday", "Friday", "Sunday"]) {
        await page.getByRole("checkbox", { name: day }).check();
      }
      await expect(page.locator(".day:checked")).toHaveCount(4); // Monday + 3
      await expect(output).toHaveText("Gender: female | Days: monday, tuesday, friday, sunday");
    });

    await test.step("Select all, then clear all", async () => {
      const selectAll = page.getByRole("checkbox", { name: "Select all days" });
      const days = page.locator(".day");

      await selectAll.check();
      for (const day of await days.all()) {
        await expect(day).toBeChecked();
      }
      await selectAll.uncheck();
      await expect(page.locator(".day:checked")).toHaveCount(0);
    });

    await test.step("Pre-checked and disabled checkboxes", async () => {
      await expect(page.getByRole("checkbox", { name: "Already checked" })).toBeChecked();
      await expect(page.getByRole("checkbox", { name: "Disabled checkbox" })).toBeDisabled();
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("3. Dropdowns", async ({ page }) => {
    const country = page.getByLabel("Country (single select)");

    await test.step("Single select: by value, by label, by index", async () => {
      await expect(country).toHaveValue(""); // nothing chosen at first

      await country.selectOption("in"); // by value
      await expect(country).toHaveValue("in");

      await country.selectOption({ label: "Canada" }); // by visible text
      await expect(country).toHaveValue("ca");

      await country.selectOption({ index: 3 }); // by position (0 = "-- Select country --")
      await expect(country).toHaveValue("uk");
    });

    await test.step("Read all the options", async () => {
      const options = country.locator("option");
      await expect(options).toHaveCount(8);
      await expect(options.nth(1)).toHaveText("India");

      const names = await options.allTextContents();
      expect(names).toContain("Japan");
      expect(names).not.toContain("France");
    });

    await test.step("Multi select", async () => {
      const colours = page.getByLabel(/Colours/);
      await colours.selectOption(["red", "green", "white"]);
      await expect(colours).toHaveValues(["red", "green", "white"]);
    });

    await test.step("Option groups and duplicates", async () => {
      const cars = page.getByLabel("Car (with option groups)");
      await cars.selectOption("audi");
      await expect(cars).toHaveValue("audi");
      await expect(cars.locator("optgroup")).toHaveCount(2);

      const animals = await page.locator("#animals option").allTextContents();
      const unique = new Set(animals);
      expect(unique.size).toBeLessThan(animals.length); // "Cat" appears twice
      expect(animals).not.toEqual([...animals].sort()); // the list is not sorted
    });

    await test.step("Disabled dropdown and datalist", async () => {
      await expect(page.getByLabel("Disabled dropdown")).toBeDisabled();

      const browser = page.getByLabel(/Browser \(datalist/);
      await browser.fill("Firefox");
      await expect(browser).toHaveValue("Firefox");
      await expect(page.locator("#browserList option")).toHaveCount(5);
    });

    await test.step("Custom dropdown (not a <select>)", async () => {
      const trigger = page.getByTestId("custom-select-trigger");
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await trigger.click();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");

      await page.getByRole("option", { name: "Mango" }).click();
      await expect(trigger).toHaveText(/Mango/);
      // The list is closed now, so its options are hidden and getByRole() would skip them.
      // A CSS locator finds hidden elements too.
      await expect(page.locator("#customSelect li[data-value='mango']")).toHaveAttribute("aria-selected", "true");
    });

    await test.step("Auto-suggest", async () => {
      const city = page.getByLabel(/Auto-suggest city/);
      await city.pressSequentially("ko");
      const suggestions = page.getByRole("listbox", { name: "City suggestions" }).getByRole("option");
      await expect(suggestions).toHaveCount(5); // waits for the delayed list
      await expect(suggestions).toHaveText(["Kochi", "Kollam", "Kozhikode", "Kolkata", "Kottayam"]);

      await suggestions.filter({ hasText: "Kozhikode" }).click();
      await expect(city).toHaveValue("Kozhikode");
      await expect(suggestions).toHaveCount(0);
    });

    await expect(page.locator("#dropdownOutput")).toContainText("Country: United Kingdom");
    await expect(page.locator("#dropdownOutput")).toContainText("Fruit: mango");
  });

  // ─────────────────────────────────────────────────────────────
  test("4. Other input types", async ({ page }) => {
    await test.step("Range slider", async () => {
      const volume = page.getByLabel(/Volume/);
      await expect(volume).toHaveValue("30");
      await volume.fill("75");
      await expect(volume).toHaveValue("75");
      await expect(page.locator("#volumeValue")).toHaveText("75");
    });

    await test.step("Colour picker", async () => {
      await page.getByLabel("Favourite colour").fill("#ff0000");
      await expect(page.locator("#colorValue")).toHaveText("#ff0000");
    });

    await test.step("Progress bar and meter", async () => {
      const progress = page.getByRole("progressbar", { name: "Task progress" });
      await expect(progress).toHaveJSProperty("value", 40);
      await page.getByRole("button", { name: "Increase progress" }).click();
      await expect(progress).toHaveJSProperty("value", 60);

      await expect(page.locator("#diskMeter")).toHaveAttribute("value", "0.7");
    });

    await test.step("Hidden input: in the page but not visible", async () => {
      const hidden = page.locator("#hiddenInput");
      await expect(hidden).toBeHidden();
      await expect(hidden).toBeAttached();
      await expect(hidden).toHaveValue("secret-123");
    });

    await test.step("Content-editable box", async () => {
      const editor = page.getByRole("textbox", { name: "Content-editable box" });
      await expect(editor).toHaveText("Edit this text");
      await editor.fill("New text from Playwright");
      await expect(editor).toHaveText("New text from Playwright");
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("5. Buttons", async ({ page }) => {
    const output = page.locator("#buttonOutput");

    await test.step("Click, double click, Shift + click", async () => {
      // exact: true, otherwise "Click me" also matches "Double click me" etc.
      await page.getByRole("button", { name: "Click me", exact: true }).click();
      await expect(output).toHaveText("Button clicked");

      await page.getByRole("button", { name: "Double click me" }).dblclick();
      await expect(output).toHaveText("Button double-clicked");

      await page.getByRole("button", { name: "Shift + click me" }).click({ modifiers: ["Shift"] });
      await expect(output).toHaveText("Shift + click detected");
    });

    await test.step("Right click opens a context menu", async () => {
      await page.getByRole("button", { name: "Right click me" }).click({ button: "right" });
      const menu = page.getByRole("menu").filter({ has: page.getByRole("menuitem", { name: "Delete" }) });
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("menuitem")).toHaveText(["Copy", "Paste", "Delete"]);
      await menu.getByRole("menuitem", { name: "Paste" }).click();
      await expect(output).toHaveText("Context menu: paste");
      await expect(menu).toBeHidden();
    });

    await test.step("Disabled button becomes enabled", async () => {
      const disabledBtn = page.locator("#disabledBtn");
      await expect(disabledBtn).toBeDisabled();
      await page.getByRole("button", { name: "Enable the disabled button" }).click();
      await expect(disabledBtn).toBeEnabled();
      await expect(disabledBtn).toHaveText("Now enabled button");
      await disabledBtn.click();
      await expect(output).toHaveText("Previously disabled button clicked");
    });

    await test.step("Icon button found by its aria-label", async () => {
      const settings = page.getByRole("button", { name: "Settings" });
      await expect(settings).toHaveAccessibleName("Settings");
      await expect(settings).toHaveAttribute("title", "Settings");
      await settings.click();
      await expect(output).toHaveText("Settings icon clicked");
    });

    await test.step("Things that act as buttons", async () => {
      await page.getByRole("button", { name: "Input type=button" }).click();
      await expect(output).toHaveText("Input button clicked");

      await page.getByRole("button", { name: "Link styled as a button" }).click();
      await expect(output).toHaveText("Link button clicked");

      await page.getByRole("button", { name: "Div with role=button" }).click();
      await expect(output).toHaveText("Div button clicked");
    });

    await test.step("Counter", async () => {
      const counter = page.getByTestId("counter");
      await expect(counter).toHaveText("0");
      for (let i = 0; i < 3; i++) {
        await page.getByRole("button", { name: "+1" }).click();
      }
      await expect(counter).toHaveText("3");
      expect(Number(await counter.textContent())).toBe(3);

      await page.getByRole("button", { name: "Reset", exact: true }).click();
      await expect(counter).toHaveText("0");
    });
  });

  // ─────────────────────────────────────────────────────────────
  test.describe("6. Registration form", () => {
    test("shows every error when submitted empty", async ({ page }) => {
      await page.getByRole("button", { name: "Submit" }).click();

      await expect(page.locator("#regUsernameError")).toHaveText("Username must be at least 3 characters");
      await expect(page.locator("#regEmailError")).toHaveText("Enter a valid email");
      await expect(page.locator("#regPasswordError")).toHaveText("Password must be at least 6 characters");
      await expect(page.locator("#regConfirmError")).toHaveText("Passwords do not match");
      await expect(page.locator("#regRoleError")).toHaveText("Select a role");
      await expect(page.locator("#regExperienceError")).toHaveText("Select your experience");
      await expect(page.locator("#regTermsError")).toHaveText("You must accept the terms");
      await expect(page.locator("#formOutput")).toHaveText("Please fix the errors above");
    });

    test("rejects a bad email and mismatched passwords", async ({ page }) => {
      await page.locator("#regUsername").fill("jino");
      await page.locator("#regEmail").fill("not-an-email");
      await page.locator("#regPassword").fill("secret1");
      await page.locator("#regConfirm").fill("secret2");
      await page.getByRole("button", { name: "Submit" }).click();

      await expect(page.locator("#regUsernameError")).toBeEmpty(); // this one is valid
      await expect(page.locator("#regEmailError")).toHaveText("Enter a valid email");
      await expect(page.locator("#regConfirmError")).toHaveText("Passwords do not match");
    });

    test("submits when everything is valid, and reset clears it", async ({ page }) => {
      await page.locator("#regUsername").fill("jino");
      await page.locator("#regEmail").fill("jino@example.com");
      await page.locator("#regPassword").fill("secret123");
      await page.locator("#regConfirm").fill("secret123");
      await page.getByLabel("Role *").selectOption("tester");
      await page.getByRole("radio", { name: "3 to 5 years" }).check();
      await page.getByLabel(/I agree to the terms/).check();
      await page.getByRole("button", { name: "Submit" }).click();

      // getByRole("status") would also match the volume <output> element, so use the id
      const result = page.locator("#formOutput");
      await expect(result).toContainText("Registration successful!");
      await expect(result).toHaveClass(/success/);
      await expect(page.locator("#registerForm .error:not(:empty)")).toHaveCount(0);

      // The output contains JSON; read it and check the data as an object.
      const text = (await result.textContent()) ?? "";
      const data = JSON.parse(text.replace("Registration successful!", ""));
      expect(data).toEqual({ username: "jino", email: "jino@example.com", role: "tester", experience: "3-5" });
      expect(data).toHaveProperty("role", "tester");

      await page.getByRole("button", { name: "Reset form" }).click();
      await expect(page.locator("#regUsername")).toHaveValue("");
      await expect(result).toBeEmpty();
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("7. Alerts, confirms and prompts", async ({ page }) => {
    const output = page.locator("#alertOutput");

    await test.step("Alert", async () => {
      page.once("dialog", async (dialog) => {
        expect(dialog.type()).toBe("alert");
        expect(dialog.message()).toBe("This is a simple alert");
        await dialog.accept();
      });
      await page.getByRole("button", { name: "Simple alert" }).click();
      await expect(output).toHaveText("Alert closed");
    });

    await test.step("Confirm: OK", async () => {
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "Confirm box" }).click();
      await expect(output).toHaveText("You pressed OK");
    });

    await test.step("Confirm: Cancel", async () => {
      page.once("dialog", (dialog) => dialog.dismiss());
      await page.getByRole("button", { name: "Confirm box" }).click();
      await expect(output).toHaveText("You pressed Cancel");
    });

    await test.step("Prompt: type an answer", async () => {
      page.once("dialog", async (dialog) => {
        expect(dialog.type()).toBe("prompt");
        expect(dialog.defaultValue()).toBe("Guest");
        await dialog.accept("Jino");
      });
      await page.getByRole("button", { name: "Prompt box" }).click();
      await expect(output).toHaveText("Hello Jino!");
    });

    await test.step("Prompt: cancel", async () => {
      page.once("dialog", (dialog) => dialog.dismiss());
      await page.getByRole("button", { name: "Prompt box" }).click();
      await expect(output).toHaveText("Prompt cancelled");
    });

    await test.step("Alert that appears after 2 seconds", async () => {
      const dialogPromise = page.waitForEvent("dialog");
      await page.getByRole("button", { name: "Alert after 2 seconds" }).click();
      const dialog = await dialogPromise;
      expect(dialog.message()).toBe("Delayed alert");
      await dialog.accept();
      await expect(output).toHaveText("Delayed alert closed");
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("8. Dynamic content and waits", async ({ page }) => {
    await test.step("Text that appears after 3 seconds", async () => {
      await page.getByRole("button", { name: "Show text after 3 seconds" }).click();
      await expect(page.locator("#showLaterOutput")).toHaveText("Waiting…");
      // expect() keeps retrying for up to 5 seconds by default, so this waits for it
      await expect(page.locator("#lateText")).toBeVisible();
      await expect(page.locator("#lateText")).toHaveText("I appeared after 3 seconds!");
    });

    await test.step("Text that disappears after 2 seconds", async () => {
      await expect(page.getByText("I will disappear")).toBeVisible();
      await page.getByRole("button", { name: "Hide text after 2 seconds" }).click();
      await expect(page.getByText("I will disappear")).toBeHidden();
    });

    await test.step("Input that is enabled after 3 seconds", async () => {
      const input = page.getByLabel("Starts disabled");
      await expect(input).toBeDisabled();
      await page.getByRole("button", { name: "Enable the input after 3 seconds" }).click();
      await expect(input).toBeEnabled({ timeout: 6000 }); // a longer wait for just this check
      await input.fill("Now I can type");
      await expect(input).toHaveAttribute("placeholder", "Now enabled");
    });

    await test.step("Spinner, then loaded data", async () => {
      await page.getByRole("button", { name: "Load data (spinner)" }).click();
      const spinner = page.getByRole("progressbar", { name: "Loading" });
      await expect(spinner).toBeVisible();
      await spinner.waitFor({ state: "detached" }); // waitFor(): wait without asserting
      await expect(page.locator("#loadedData li")).toHaveText(["Alpha", "Beta", "Gamma"]);
    });

    await test.step("Text that changes", async () => {
      const text = page.locator("#changeText");
      await page.getByRole("button", { name: "Change text after 2 seconds" }).click();
      await expect(text).not.toHaveText("Original text");
      await expect(text).toHaveText("Text has changed!");
    });

    await test.step("Add and remove list items", async () => {
      const items = page.getByRole("list", { name: "Dynamic list" }).getByRole("listitem");
      await expect(items).toHaveCount(3);

      await page.getByLabel("New list item").fill("Playwright");
      await page.getByRole("button", { name: "Add item" }).click();
      await expect(items).toHaveCount(4);
      await expect(items.last()).toHaveText("Playwright");
      await expect(page.locator("#itemCount")).toHaveText("4");

      await page.getByRole("button", { name: "Remove last" }).click();
      await page.getByRole("button", { name: "Remove last" }).click();
      await expect(items).toHaveCount(2);
      await expect(items).toHaveText(["Item 1", "Item 2"]);

      // expect.poll(): keeps re-running a function until its result passes
      await expect.poll(async () => Number(await page.locator("#itemCount").textContent())).toBe(2);
    });

    await test.step("Value that changes on every load: match a pattern", async () => {
      await expect(page.locator("#randomId")).toHaveText(/^ID-[A-Z0-9]{6}$/);
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("9. Mouse: hover, tooltips, drag and drop", async ({ page }) => {
    await test.step("Hover box", async () => {
      await expect(page.locator("#hoverStatus")).toHaveText("not hovered");
      await page.locator("#hoverBox").hover();
      await expect(page.locator("#hoverStatus")).toHaveText("hovered");
    });

    await test.step("Hover menu", async () => {
      const profile = page.getByRole("menuitem", { name: "Profile" });
      await expect(profile).toBeHidden();
      await page.getByRole("button", { name: "Hover over me" }).hover();
      await expect(profile).toBeVisible();
      await profile.click();
      await expect(page.locator("#dragOutput")).toHaveText("Menu clicked: Profile");
    });

    await test.step("Tooltips", async () => {
      const tooltip = page.getByRole("tooltip");
      await expect(tooltip).toBeHidden();
      await page.getByRole("button", { name: "Hover for tooltip" }).hover();
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toHaveText("This is a custom tooltip");

      await expect(page.getByText("Text with a title attribute")).toHaveAttribute("title", "Native title tooltip");
    });

    await test.step("Drag and drop with dragTo()", async () => {
      const target = page.getByTestId("drop-target");
      const source = page.getByTestId("drag-source");
      // Search inside the source box: "Apple" is also an option in the fruit dropdown
      await source.getByText("Apple").dragTo(target);
      await expect(target).toContainText("Apple");
      await expect(page.locator("#dragOutput")).toHaveText("Dropped Apple into Drop here");
    });

    await test.step("Drag and drop step by step with the mouse", async () => {
      const target = page.getByTestId("drop-target");
      await page.getByTestId("drag-source").getByText("Banana").hover();
      await page.mouse.down();
      await target.hover();
      await page.mouse.up();
      await expect(target.locator(".draggable")).toHaveCount(2);
      await expect(page.getByTestId("drag-source").locator(".draggable")).toHaveText(["Cherry"]);
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("10. Keyboard", async ({ page }) => {
    await test.step("Single keys and key combinations", async () => {
      const keyInput = page.getByLabel("Press any key here");
      await keyInput.press("a");
      await expect(page.locator("#keyOutput")).toHaveText("Last key: a");
      await keyInput.press("Shift+B");
      await expect(page.locator("#keyOutput")).toHaveText("Last key: Shift+B");
      await keyInput.press("ArrowLeft");
      await expect(page.locator("#keyOutput")).toHaveText("Last key: ArrowLeft");
    });

    await test.step("Type, then press Enter", async () => {
      const enterInput = page.getByLabel("Type and press Enter");
      await enterInput.fill("Playwright");
      await enterInput.press("Enter");
      await expect(page.locator("#enterOutput")).toHaveText("You entered: Playwright");
    });

    await test.step("Select all, copy and paste", async () => {
      await page.getByLabel(/Copy from/).click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.press("ControlOrMeta+C");
      await page.getByLabel(/Paste into/).click();
      await page.keyboard.press("ControlOrMeta+V");
      await expect(page.getByLabel(/Paste into/)).toHaveValue("Copy this text");
    });

    await test.step("keyboard.type() and Backspace", async () => {
      const tab1 = page.getByPlaceholder("Tab 1");
      await tab1.click();
      await page.keyboard.type("Hello");
      await page.keyboard.press("Backspace");
      await expect(tab1).toHaveValue("Hell");
    });

    await test.step("Tab moves focus to the next field", async () => {
      await page.getByPlaceholder("Tab 1").focus();
      await page.keyboard.press("Tab");
      await expect(page.getByPlaceholder("Tab 2")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByPlaceholder("Tab 3")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(page.getByPlaceholder("Tab 2")).toBeFocused();
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("11. Tables", async ({ page }) => {
    await test.step("Static table: headers, rows, a cell", async () => {
      const table = page.getByRole("table", { name: "Books" });
      await expect(table.locator("thead th")).toHaveText(["Book", "Author", "Subject", "Price"]);

      const rows = table.locator("tbody tr");
      await expect(rows).toHaveCount(6);
      await expect(rows.first().locator("td")).toHaveCount(4);

      // Find a row by its text, then read a cell in it
      const playwrightRow = rows.filter({ hasText: "Master Playwright" });
      await expect(playwrightRow.locator("td").nth(3)).toHaveText("3000");

      // Rows that do NOT contain some text
      await expect(rows.filter({ hasNotText: "Learn" })).toHaveCount(2);

      // Count rows by one author
      await expect(rows.filter({ hasText: "Mukesh" })).toHaveCount(2);
    });

    await test.step("Static table: total of the Price column", async () => {
      const prices = await page.locator("#staticTable tbody tr td:nth-child(4)").allTextContents();
      const total = prices.map(Number).reduce((sum, price) => sum + price, 0);
      expect(total).toBe(7100);
    });

    await test.step("Paginated table: change page and select rows", async () => {
      const rows = page.locator("#productBody tr");
      const pages = page.locator("#pager button");
      await expect(pages).toHaveCount(3);
      await expect(rows).toHaveCount(5);
      await expect(rows.first()).toContainText("Product A");

      await pages.filter({ hasText: "2" }).click();
      await expect(pages.nth(1)).toHaveClass(/active/);
      await expect(rows.first()).toContainText("Product F");

      await page.getByRole("checkbox", { name: "Select Product G" }).check();
      await pages.filter({ hasText: "1" }).click();
      await page.getByRole("checkbox", { name: "Select Product B" }).check();
      await expect(page.locator("#tableOutput")).toHaveText("Selected products: Product B, Product G");

      // the choice is remembered when you go back to page 2
      await pages.filter({ hasText: "2" }).click();
      await expect(page.getByRole("checkbox", { name: "Select Product G" })).toBeChecked();
    });

    await test.step("Find a product on any page", async () => {
      const wanted = "Product M";
      const pages = page.locator("#pager button");
      for (let i = 0; i < (await pages.count()); i++) {
        await pages.nth(i).click();
        if ((await page.locator("#productBody tr", { hasText: wanted }).count()) > 0) break;
      }
      const row = page.locator("#productBody tr", { hasText: wanted });
      await expect(row).toBeVisible();
      await expect(row.locator("td").nth(2)).toHaveText("1950");
    });

    await test.step("Sortable table", async () => {
      const salaryCells = page.locator("#sortTable tbody td:nth-child(3)");
      await page.getByRole("columnheader", { name: /Salary/ }).click();
      const ascending = (await salaryCells.allTextContents()).map(Number);
      expect(ascending).toEqual([...ascending].sort((a, b) => a - b));

      await page.getByRole("columnheader", { name: /Salary/ }).click();
      await expect(page.locator("#sortTable tbody tr").first()).toContainText("Bala"); // highest first
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("12. Iframes", async ({ page }) => {
    await test.step("frameLocator()", async () => {
      const frame = page.frameLocator("#frame1");
      await expect(frame.getByRole("heading")).toHaveText("Inside iframe 1");
      await frame.getByLabel("Frame input").fill("Hello frame");
      await frame.getByRole("button", { name: "Submit" }).click();
      await expect(frame.locator("#frameOut")).toHaveText("Frame says: Hello frame");
    });

    await test.step("contentFrame(): the same thing, starting from a locator", async () => {
      const frame = page.getByTitle("Simple frame").contentFrame();
      await expect(frame.getByLabel("Frame input")).toHaveValue("Hello frame");
    });

    await test.step("An iframe inside another iframe", async () => {
      const inner = page.frameLocator("#frame2").frameLocator("#innerFrame");
      await inner.getByLabel("Inner input").fill("Deep inside");
      await expect(inner.getByLabel("Inner input")).toHaveValue("Deep inside");
    });

    await test.step("Elements in a frame are not found from the page directly", async () => {
      await expect(page.locator("#frameInput")).toHaveCount(0);
      expect(page.frames().length).toBe(4); // main page + 3 iframes
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("13. Shadow DOM", async ({ page }) => {
    // CSS and getBy… locators look inside open shadow roots automatically.
    await page.getByLabel("Shadow input").fill("Hello shadow");
    await page.getByRole("button", { name: "Shadow button" }).click();
    await expect(page.locator("#shadowOutput")).toHaveText("Shadow says: Hello shadow");

    // Narrowing down from the host element also works
    await expect(page.locator("#shadowHost").getByText("inside a shadow root")).toBeVisible();

    // XPath does NOT look inside shadow roots
    await expect(page.locator("//input[@id='shadowInput']")).toHaveCount(0);
  });

  // ─────────────────────────────────────────────────────────────
  test("14. Popup window and new tab link", async ({ page, context }) => {
    await test.step("Popup", async () => {
      const popupPromise = page.waitForEvent("popup");
      await page.getByRole("button", { name: "Open popup window" }).click();
      const popup = await popupPromise;

      await expect(popup.locator("#popupHeading")).toHaveText("Hello from the popup");
      expect(context.pages().length).toBe(2);

      await popup.close();
      expect(context.pages().length).toBe(1);
      await expect(page.getByTestId("page-heading")).toBeVisible(); // back on the main page
    });

    await test.step("New tab link (checked without opening it: it needs internet)", async () => {
      const link = page.getByRole("link", { name: /Open playwright\.dev/ });
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("href", "https://playwright.dev/");
      /* With internet, you would open it like this:
         const newTabPromise = context.waitForEvent("page");
         await link.click();
         const newTab = await newTabPromise;
         await expect(newTab).toHaveTitle(/Playwright/);                       */
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("15. Widgets: modal, toast, tabs, accordion", async ({ page }) => {
    await test.step("Modal: Save", async () => {
      const modal = page.getByRole("dialog", { name: "Confirm action" });
      await expect(modal).toBeHidden();
      await page.getByRole("button", { name: "Open modal" }).click();
      await expect(modal).toBeVisible();
      await expect(modal).toContainText("Do you want to save the changes?");
      await modal.getByRole("button", { name: "Save" }).click();
      await expect(modal).toBeHidden();
      await expect(page.locator("#modalOutput")).toHaveText("Changes saved");
    });

    await test.step("Modal: Cancel", async () => {
      await page.getByRole("button", { name: "Open modal" }).click();
      await page.getByRole("dialog", { name: "Confirm action" }).getByRole("button", { name: "Cancel" }).click();
      await expect(page.locator("#modalOutput")).toHaveText("Cancelled");
    });

    await test.step("Toast that disappears by itself", async () => {
      await page.getByRole("button", { name: /Show toast/ }).click();
      const toast = page.getByRole("alert");
      await expect(toast).toHaveText("Saved successfully!");
      await expect(toast).toBeHidden({ timeout: 5000 });
    });

    await test.step("Tabs", async () => {
      const home = page.getByRole("tab", { name: "Home" });
      const profile = page.getByRole("tab", { name: "Profile" });
      await expect(home).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel")).toHaveText("Welcome to the Home tab.");

      await profile.click();
      await expect(profile).toHaveAttribute("aria-selected", "true");
      await expect(home).toHaveAttribute("aria-selected", "false");
      await expect(page.getByRole("tabpanel")).toHaveText("This is the Profile tab.");
      await expect(page.locator("#panelHome")).toBeHidden();
    });

    await test.step("Accordion (details / summary)", async () => {
      const faq1 = page.locator("#faq1");
      await expect(faq1).not.toHaveAttribute("open");
      await expect(faq1.getByText("A framework for end-to-end testing")).toBeHidden();

      await faq1.getByText("What is Playwright?").click();
      await expect(faq1).toHaveAttribute("open", "");
      await expect(faq1.getByText("A framework for end-to-end testing")).toBeVisible();

      await expect(page.locator("#faq3")).toHaveAttribute("open"); // open from the start
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("16. Visible vs hidden elements", async ({ page }) => {
    await test.step("display: none", async () => {
      const el = page.locator("#displayTarget");
      await expect(el).toBeVisible();
      await page.getByRole("button", { name: "Toggle display:none" }).click();
      await expect(el).toBeHidden();
      await expect(el).toBeAttached(); // still in the page, just not shown
      expect(await el.isVisible()).toBe(false);
    });

    await test.step("visibility: hidden", async () => {
      const el = page.locator("#visibilityTarget");
      await page.getByRole("button", { name: "Toggle visibility:hidden" }).click();
      await expect(el).toBeHidden();
      await expect(el).toHaveClass("output invisible");
      await expect(el).toHaveCSS("visibility", "hidden");
    });

    await test.step("Removed from the page", async () => {
      const el = page.locator("#removeTarget");
      await page.getByRole("button", { name: "Remove / add element" }).click();
      await expect(el).not.toBeAttached();
      await expect(el).toHaveCount(0);
      await page.getByRole("button", { name: "Remove / add element" }).click();
      await expect(el).toBeVisible();
    });

    await test.step("Always hidden and zero-size elements count as hidden", async () => {
      await expect(page.locator("#alwaysHidden")).toBeHidden();
      await expect(page.locator("#alwaysHidden")).toHaveText("You cannot see me"); // text can still be read
      await expect(page.locator("#zeroSize")).toBeHidden();
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("17. File upload and download", async ({ page }) => {
    const output = page.locator("#fileOutput");

    await test.step("Upload one file", async () => {
      // A file made in memory, so no real file is needed on disk
      await page.getByLabel("Upload one file").setInputFiles({
        name: "resume.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("fake pdf content"),
      });
      await expect(output).toContainText("Single: resume.pdf");
    });

    await test.step("Upload several files, then remove them", async () => {
      const multi = page.getByLabel("Upload several files");
      await multi.setInputFiles([
        { name: "one.txt", mimeType: "text/plain", buffer: Buffer.from("1") },
        { name: "two.txt", mimeType: "text/plain", buffer: Buffer.from("2") },
      ]);
      await expect(output).toContainText("Multiple (2): one.txt, two.txt");
      expect(await multi.evaluate((el: HTMLInputElement) => el.files?.length)).toBe(2);

      await multi.setInputFiles([]); // clears the selection
      await expect(output).toContainText("Multiple (0): none");
    });

    await test.step("Download from a button", async () => {
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download a .txt file" }).click();
      const download = await downloadPromise;

      expect(download.suggestedFilename()).toBe("sample.txt");
      const savedPath = test.info().outputPath(download.suggestedFilename());
      await download.saveAs(savedPath);
      expect(fs.existsSync(savedPath)).toBeTruthy();
      expect(fs.readFileSync(savedPath, "utf-8")).toContain("Hello from the Playwright practice page!");
    });

    await test.step("Download from a link", async () => {
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("link", { name: /Download report\.csv/ }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("report.csv");
    });
  });

  // ─────────────────────────────────────────────────────────────
  test("18. Scrolling", async ({ page }) => {
    // Done first, while the page is still at the top
    await test.step("Scroll an element into view", async () => {
      const footer = page.getByText("You scrolled all the way down!");
      await expect(footer).not.toBeInViewport();
      await footer.scrollIntoViewIfNeeded();
      await expect(footer).toBeInViewport();
    });

    await test.step("Scrolling a box loads more items", async () => {
      const box = page.getByLabel("Infinite scroll list");
      await expect(box.locator(".scroll-item")).toHaveCount(10);

      await box.hover();
      await page.mouse.wheel(0, 1000); // scroll the box under the mouse
      await expect(box.locator(".scroll-item")).toHaveCount(20);
      await expect(page.locator("#scrollOutput")).toHaveText("Loaded items: 20");
    });
  });
});
