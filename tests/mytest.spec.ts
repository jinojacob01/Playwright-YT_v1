import {test, expect} from "@playwright/test";

test("Verify page title", async ({page})=>{
    await page.goto("https://testautomationpractice.blogspot.com/");
    await expect(page).toHaveTitle("Automation Testing Practice");
    let title:string = await page.title();
    console.log("Title :- ", title);

})
