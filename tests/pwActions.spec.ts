import {test, expect, Locator}  from "@playwright/test"

test("Test fields", async ({page}) => {
    await page.goto("http://127.0.0.1:5500/practice-app/index.html")
    const fName:Locator = page.locator("#firstName")
    const lName:Locator = page.getByRole('textbox', {name : 'Last name'})

    await fName.fill("Jino");
    await lName.fill("Jacob");

    console.log(await fName.inputValue())
    await expect(fName).toHaveValue("Jino")

    await page.locator("#dob").click();
    

})